#include <string.h>
#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "esp_log.h"
#include "driver/uart.h"
#include "driver/gpio.h"
#include "lorawan_task.h"
#include "common.h"
#include "cayennelpp.h"
#include "rak3172.h"
#include "nvs_utils.h"

static const char *TAG = "LORAWAN_TASK";

#define LORA_UART_NUM             CONFIG_LORA_UART_NUM
#define LORA_TX_PIN               CONFIG_LORA_TX_PIN
#define LORA_RX_PIN               CONFIG_LORA_RX_PIN
#define LORA_RESET_PIN            CONFIG_LORA_RESET_PIN
#define LORA_BAUD_RATE            115200

static rak3172_t rak3172_ctx;
static lorawan_state_t current_state = LORA_IDLE;
static bool module_joined = false;
static int send_retries = 0;
static uint32_t next_tx_at = 0;
static uint32_t last_join_check = 0;

static esp_err_t uart_read_line(uart_port_t uart_num, char *buf, size_t max_len, uint32_t timeout_ms)
{
    size_t pos = 0;
    TickType_t start = xTaskGetTickCount();
    TickType_t timeout = pdMS_TO_TICKS(timeout_ms);

    while (pos < max_len - 1) {
        if ((xTaskGetTickCount() - start) >= timeout) {
            return ESP_ERR_TIMEOUT;
        }
        char c;
        int len = uart_read_bytes(LORA_UART_NUM, (uint8_t *)&c, 1, pdMS_TO_TICKS(10));
        if (len > 0) {
            if (c == '\n') {
                buf[pos] = '\0';
                return ESP_OK;
            }
            if (c != '\r') {
                buf[pos++] = c;
            }
        } else {
            vTaskDelay(pdMS_TO_TICKS(1));
        }
    }
    buf[pos] = '\0';
    return ESP_OK;
}

static esp_err_t rak3172_send_raw(const char *cmd)
{
    uart_flush(LORA_UART_NUM);
    int len = uart_write_bytes(LORA_UART_NUM, cmd, strlen(cmd));
    if (len < 0) return ESP_FAIL;
    len = uart_write_bytes(LORA_UART_NUM, "\r\n", 2);
    return (len == 2) ? ESP_OK : ESP_FAIL;
}

static bool rak3172_check_joined(void)
{
    char resp[64];
    if (rak3172_send_cmd("AT+NJS=?", resp, sizeof(resp), 3000) == ESP_OK) {
        if (strstr(resp, "NJS=1")) return true;
    }
    vTaskDelay(pdMS_TO_TICKS(200));
    if (rak3172_send_cmd("AT+NJS=?", resp, sizeof(resp), 3000) == ESP_OK) {
        if (strstr(resp, "NJS=1")) return true;
    }
    return false;
}

static esp_err_t rak3172_join_internal(void)
{
    ESP_LOGI(TAG, "Starting join procedure");
    char resp[128];
    
    for (int attempt = 0; attempt < 3; attempt++) {
        ESP_LOGI(TAG, "Join attempt %d/3", attempt + 1);
        if (rak3172_send_cmd("AT+JOIN", resp, sizeof(resp), 30000) != ESP_OK) continue;
        
        TickType_t start = xTaskGetTickCount();
        while ((xTaskGetTickCount() - start) < pdMS_TO_TICKS(30000)) {
            if (rak3172_send_cmd("", resp, sizeof(resp), 2000) == ESP_OK) {
                ESP_LOGI(TAG, "<- %s", resp);
                if (strstr(resp, "JOINED")) {
                    return ESP_OK;
                }
                if (strstr(resp, "JOIN_FAIL") || strstr(resp, "ERROR")) break;
            }
        }
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
    return ESP_FAIL;
}

static esp_err_t rak3172_configure(void)
{
    char resp[64];
    // rak3172_send_cmd("AT+CFM=0", resp, sizeof(resp), 1000);
    // rak3172_send_cmd("AT+CLASS=C", resp, sizeof(resp), 1000);
    // rak3172_send_cmd("AT+ADR=0", resp, sizeof(resp), 1000);
    // rak3172_send_cmd("AT+CFM=?", resp, sizeof(resp), 1000);
    // ESP_LOGI(TAG, "CFM confirmed: %s", resp);
    return ESP_OK;
}

static void handle_downlink(const char *evt)
{
    if (strstr(evt, "RX")) {
        ESP_LOGI(TAG, "Downlink received: %s", evt);
        if (strstr(evt, "RELAY_ON")) {
            gpio_set_level(CONFIG_RELAY_PIN, 0);
        } else if (strstr(evt, "RELAY_OFF")) {
            gpio_set_level(CONFIG_RELAY_PIN, 1);
        }
    }
}

esp_err_t lorawan_task_init(void)
{
    ESP_ERROR_CHECK(uart_driver_install(LORA_UART_NUM, 512 * 2, 0, 0, NULL, 0));
    
    uart_config_t uart_config = {
        .baud_rate = 115200,
        .data_bits = UART_DATA_8_BITS,
        .parity = UART_PARITY_DISABLE,
        .stop_bits = UART_STOP_BITS_1,
        .flow_ctrl = UART_HW_FLOWCTRL_DISABLE,
        .source_clk = UART_SCLK_DEFAULT,
    };
    ESP_ERROR_CHECK(uart_param_config(LORA_UART_NUM, &uart_config));
    ESP_ERROR_CHECK(uart_set_pin(LORA_UART_NUM, CONFIG_LORA_TX_PIN, CONFIG_LORA_RX_PIN, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE));

    gpio_config_t io_conf = {
        .pin_bit_mask = (1ULL << CONFIG_LORA_RESET_PIN),
        .mode = GPIO_MODE_OUTPUT,
        .pull_up_en = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    gpio_config(&io_conf);
    gpio_set_level(CONFIG_LORA_RESET_PIN, 1);

    ESP_LOGI(TAG, "LoRa UART initialized");
    
    // Reset module
    gpio_set_level(CONFIG_LORA_RESET_PIN, 0);
    vTaskDelay(pdMS_TO_TICKS(300));
    gpio_set_level(CONFIG_LORA_RESET_PIN, 1);
    vTaskDelay(pdMS_TO_TICKS(1500));
    uart_flush(LORA_UART_NUM);
    
    char resp[128];
    // rak3172_send_cmd("AT+VER=?", resp, sizeof(resp), 3000);
    // ESP_LOGI(TAG, "FW version: %s", resp);
    
    rak3172_configure();
    
    nvs_load_joined(&module_joined);
    if (module_joined) {
        // rak3172_check_joined();
        ESP_LOGI(TAG, "Module already joined");
    }
    
    if (!module_joined) {
        rak3172_join_internal();
    }
    
    next_tx_at = xTaskGetTickCount() + pdMS_TO_TICKS(60000);
    ESP_LOGI(TAG, "LoRaWAN task initialized, first TX in 60s");
    return ESP_OK;
}

void lorawan_task(void *pvParameters)
{
    ESP_LOGI(TAG, "LoRaWAN task started");
    lorawan_task_init();

    char resp[256];
    meter_data_t meter_data;
    lorawan_tx_t tx_data;
    uint8_t payload[CAYENNE_LPP_MAX_SIZE];
    size_t payload_len;

    while (1) {
        if (current_state == LORA_IDLE) {
            if (uxQueueMessagesWaiting(lorawan_tx_queue) > 0) {
                if (xQueueReceive(lorawan_tx_queue, &tx_data, 0) == pdTRUE) {
                    current_state = LORA_SENDING;
                    memcpy(payload, tx_data.payload, tx_data.len);
                    payload_len = tx_data.len;
                    send_retries = 0;
                    ESP_LOGI(TAG, "Sending %d bytes (confirmed=%d)", payload_len, tx_data.confirmed);
                }
            } else if (!module_joined && (xTaskGetTickCount() - last_join_check > pdMS_TO_TICKS(30000))) {
                last_join_check = xTaskGetTickCount();
                // rak3172_join_internal();
            } else if (module_joined && (xTaskGetTickCount() >= next_tx_at)) {
                if (xQueueReceive(meter_queue, &meter_data, 0) == pdTRUE && meter_data.valid) {
                    payload_len = cayennelpp_encode(payload, sizeof(payload), &meter_data);
                    if (payload_len > 0) {
                        current_state = LORA_SENDING;
                        send_retries = 0;
                        ESP_LOGI(TAG, "Scheduled TX: %d bytes", payload_len);
                    }
                }
                next_tx_at = xTaskGetTickCount() + pdMS_TO_TICKS(300000);
            }
        } else if (current_state == LORA_SENDING) {
            char hex_payload[CAYENNE_LPP_MAX_SIZE * 2 + 1];
            for (size_t i = 0; i < payload_len; i++) {
                sprintf(&hex_payload[i * 2], "%02X", payload[i]);
            }
            
            char cmd[256];
            snprintf(cmd, sizeof(cmd), "AT+SEND=1:%s", hex_payload);
            
            if (rak3172_send_cmd(cmd, resp, sizeof(resp), 3000) == ESP_OK) {
                ESP_LOGI(TAG, "<- %s", resp);
                if (strstr(resp, "OK")) {
                    ESP_LOGI(TAG, "Send accepted, awaiting TX_DONE...");
                    TickType_t send_start = xTaskGetTickCount();
                    bool tx_done = false;
                    
                    while ((xTaskGetTickCount() - send_start) < pdMS_TO_TICKS(18000)) {
                        if (rak3172_send_cmd("", resp, sizeof(resp), 2000) == ESP_OK) {
                            ESP_LOGI(TAG, "<- %s", resp);
                            if (strstr(resp, "TX_DONE")) {
                                tx_done = true;
                                break;
                            }
                            if (strstr(resp, "TX_FAIL") || strstr(resp, "ERROR") || strstr(resp, "AT_BUSY")) {
                                break;
                            }
                            if (strstr(resp, "RX")) {
                                handle_downlink(resp);
                            }
                        }
                    }
                    
                    if (tx_done) {
                        ESP_LOGI(TAG, "TX_DONE confirmed");
                        send_retries = 0;
                        current_state = LORA_IDLE;
                        next_tx_at = xTaskGetTickCount() + pdMS_TO_TICKS(300000);
                    } else {
                        send_retries++;
                        ESP_LOGW(TAG, "TX failed, retry %d/%d", send_retries, 2);
                        if (send_retries >= 2) {
                            ESP_LOGE(TAG, "Max retries reached, resetting module");
                            // rak3172_reset_module();
                            module_joined = false;
                            nvs_save_joined(false);
                            current_state = LORA_IDLE;
                        }
                    }
                } else {
                    send_retries++;
                    if (send_retries >= 2) {
                        ESP_LOGE(TAG, "Send command failed, resetting");
                        // rak3172_reset_module();
                        module_joined = false;
                        nvs_save_joined(false);
                        current_state = LORA_IDLE;
                    }
                }
            }
        }
        
        if (current_state == LORA_IDLE && module_joined) {
            // rak3172_check_joined();
        }

        // Async event check
        // if (uxQueueMessagesWaiting(lorawan_tx_queue) == 0 && current_state == LORA_IDLE) {
        //     rak3172_send_cmd("", resp, sizeof(resp), 100);
        //     if (strlen(resp) > 0) {
        //         if (strstr(resp, "RX")) handle_downlink(resp);
        //     }
        // }

        vTaskDelay(pdMS_TO_TICKS(100));
    }
}