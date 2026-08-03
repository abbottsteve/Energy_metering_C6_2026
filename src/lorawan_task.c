#include <string.h>
#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "esp_log.h"
#include "driver/gpio.h"
#include "lorawan_task.h"
#include "common.h"
#include "cayennelpp.h"
#include "rak3172.h"
#include "nvs_utils.h"

static const char *TAG = "LORAWAN_TASK";

#define LORA_UART_NUM     CONFIG_LORA_UART_NUM
#define LORA_TX_PIN       CONFIG_LORA_TX_PIN
#define LORA_RX_PIN       CONFIG_LORA_RX_PIN
#define LORA_RESET_PIN    CONFIG_LORA_RESET_PIN
#define LORA_BAUD_RATE    115200

#define TX_INTERVAL_MS    (CONFIG_TX_INTERVAL_SEC * 1000)
#define SEND_RETRY_MS     60000
#define JOIN_CHECK_MS     300000
#define SEND_TIMEOUT_MS   18000
#define MAX_SEND_RETRIES  2

typedef enum { IDLE, SENDING, LISTENING } send_state_t;

static rak3172_t rak;
static bool module_joined = false;
static send_state_t lora_state = IDLE;
static uint32_t next_tx_at = 0;
static uint32_t last_join_check = 0;
static uint32_t send_start = 0;
static int send_retries = 0;

static uint32_t now_ms(void)
{
    return (uint32_t)(xTaskGetTickCount() * portTICK_PERIOD_MS);
}

static void bytes_to_hex(const uint8_t *buf, size_t len, char *out)
{
    static const char hexdig[] = "0123456789abcdef";
    size_t p = 0;
    for (size_t i = 0; i < len && p < 64; i++) {
        out[p++] = hexdig[(buf[i] >> 4) & 0x0F];
        out[p++] = hexdig[buf[i] & 0x0F];
    }
    out[p] = '\0';
}

/* Downlink relay control: payload byte 1 -> relay ON, 0 -> relay OFF.
 * Relay is active-low.
 * RUI4 event format: +EVT:RX_1,<time>,<port>,<payload>,<rssi> - the payload
 * is the 4th comma-separated field (some builds omit the trailing rssi). */
static void handle_downlink(const char *line)
{
    if (strstr(line, "RX_1") == NULL && strstr(line, "RX_2") == NULL &&
        strstr(line, "RX_C") == NULL && strstr(line, "RECV") == NULL) {
        return;
    }
    ESP_LOGI(TAG, "*** Downlink received: %s ***", line);

    const char *fields[4] = { 0 };
    const char *p = line;
    int n = 0;
    while (n < 4 && p != NULL) {
        fields[n++] = p;
        p = strchr(p, ',');
        if (p != NULL) p++;
    }
    if (n < 2) return;
    const char *payload = (n >= 4) ? fields[3] : fields[n - 1];
    if (payload[0] == '0' && (payload[1] == 'x' || payload[1] == 'X')) payload += 2;

    unsigned byte0 = 0;
    for (int i = 0; i < 2; i++) {
        byte0 <<= 4;
        char c = payload[i];
        if (c >= '0' && c <= '9') byte0 |= (unsigned)(c - '0');
        else if (c >= 'a' && c <= 'f') byte0 |= (unsigned)(c - 'a' + 10);
        else if (c >= 'A' && c <= 'F') byte0 |= (unsigned)(c - 'A' + 10);
    }
    if (byte0 == 1) {
        gpio_set_level(CONFIG_RELAY_PIN, 0);
        ESP_LOGI(TAG, "[Relay] +++ ON +++");
    } else if (byte0 == 0) {
        gpio_set_level(CONFIG_RELAY_PIN, 1);
        ESP_LOGI(TAG, "[Relay] --- OFF ---");
    }
}

/* Drain unsolicited module output (Class C downlinks arriving during the
 * Modbus read would otherwise be flushed by the next command). */
static void drain_async(void)
{
    char line[160];
    while (rak3172_read_line(&rak, line, sizeof(line), 20) == ESP_OK) {
        if (line[0] == '\0') continue;
        if (line[0] == 'A' && strncmp(line, "AT", 2) == 0) continue;
        if (strcmp(line, "OK") == 0) continue;
        if (strncmp(line, "ERROR", 5) == 0) continue;
        if (strstr(line, "TX_DONE") || strstr(line, "TX_OK") ||
            strstr(line, "TX_FAIL")) {
            continue;
        }
        handle_downlink(line);
    }
}

static void reset_module(void)
{
    ESP_LOGW(TAG, "+++ Resetting module +++");
    rak3172_hw_reset(&rak);
    module_joined = false;
    lora_state = IDLE;
    send_retries = 0;
    last_join_check = now_ms();
    next_tx_at = now_ms() + SEND_RETRY_MS;
    nvs_save_joined(false);
}

static void send_fail(void)
{
    send_retries++;
    if (send_retries >= MAX_SEND_RETRIES) {
        ESP_LOGW(TAG, "Max send retries reached, resetting module");
        reset_module();
        return;
    }
    next_tx_at = now_ms() + SEND_RETRY_MS;
    lora_state = IDLE;
}

static bool check_and_rejoin(void)
{
    if (rak3172_is_joined(&rak)) {
        if (!module_joined) {
            module_joined = true;
            nvs_save_joined(true);
            ESP_LOGI(TAG, "+++ Module is joined +++");
        }
        return true;
    }
    module_joined = false;
    ESP_LOGW(TAG, "Module not joined, attempting rejoin");
    for (int attempt = 0; attempt < 2; attempt++) {
        if (rak3172_join(&rak, 30000) == ESP_OK) {
            module_joined = true;
            nvs_save_joined(true);
            ESP_LOGI(TAG, "+++ Rejoin successful +++");
            return true;
        }
        ESP_LOGW(TAG, "Rejoin attempt failed, resetting module");
        reset_module();
        vTaskDelay(pdMS_TO_TICKS(2000));
    }
    return module_joined;
}

esp_err_t lorawan_task_init(void)
{
    rak3172_config_t config = {
        .uart_num = LORA_UART_NUM,
        .tx_pin = LORA_TX_PIN,
        .rx_pin = LORA_RX_PIN,
        .reset_pin = LORA_RESET_PIN,
        .baud_rate = LORA_BAUD_RATE,
    };
    esp_err_t err = rak3172_init(&rak, &config);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "RAK3172 init failed: %s", esp_err_to_name(err));
        return err;
    }
    ESP_LOGI(TAG, "RAK3172 on UART%d TX=%d RX=%d reset=%d", LORA_UART_NUM,
             LORA_TX_PIN, LORA_RX_PIN, LORA_RESET_PIN);

    err = rak3172_set_config(&rak);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "RAK3172 config failed (%s) - continuing, join will retry", esp_err_to_name(err));
    }

    char resp[128];
    if (rak3172_send_cmd(&rak, "AT+VER=?", resp, sizeof(resp), 3000) == ESP_OK) {
        ESP_LOGI(TAG, "FW version: %s", resp);
    }

    ESP_LOGI(TAG, "Checking join status (AT+NJS=?)...");
    if (rak3172_is_joined(&rak)) {
        module_joined = true;
        ESP_LOGI(TAG, "+++ Already joined LoRaWAN network +++");
    } else {
        ESP_LOGI(TAG, "Not joined, starting join procedure...");
        for (int attempt = 0; attempt < 3 && !module_joined; attempt++) {
            ESP_LOGI(TAG, "Join attempt %d/3 (AT+JOIN)", attempt + 1);
            if (rak3172_join(&rak, 30000) == ESP_OK) {
                module_joined = true;
                nvs_save_joined(true);
                ESP_LOGI(TAG, "+++ Joined LoRaWAN network +++");
                break;
            } else {
                ESP_LOGI(TAG, "Join attempt failed, retrying in 5s...");
                vTaskDelay(pdMS_TO_TICKS(5000));
            }
        }
        if (!module_joined) {
            ESP_LOGI(TAG, "--- Join failed ---");
        }
    }

    next_tx_at = now_ms() + 60000;
    ESP_LOGI(TAG, "Ready - first uplink in 60s");
    return ESP_OK;
}

void lorawan_task(void *pvParameters)
{
    ESP_LOGI(TAG, "LoRaWAN task started");
    lorawan_task_init();

    while (1) {
        uint32_t now = now_ms();

        if (lora_state == IDLE) {
            drain_async();

            bool join_due = !last_join_check ||
                (now - last_join_check) > (module_joined ? JOIN_CHECK_MS : JOIN_RETRY_MS);
            bool send_due = !next_tx_at || now >= next_tx_at;
            if (join_due && (!send_due || !module_joined)) {
                last_join_check = now;
                check_and_rejoin();
            }

            if (!module_joined) {
                vTaskDelay(pdMS_TO_TICKS(500));
                continue;
            }
        }

        switch (lora_state) {
        case IDLE:
            if (next_tx_at && now < next_tx_at) break;
            /* Anchor the next slot before reading: uplinks stay exactly
             * TX_INTERVAL_MS apart regardless of how long the cycle took. */
            next_tx_at = now + TX_INTERVAL_MS;
            send_start = now;

            /* Take the newest reading: meter pushes every 60s but TX only
             * every TX_INTERVAL_MS, so drain the queue and keep the last. */
            meter_data_t md;
            if (xQueueReceive(meter_queue, &md, 0) != pdTRUE || !md.valid) {
                ESP_LOGW(TAG, "No valid meter reading yet - skipping TX");
                next_tx_at = now + SEND_RETRY_MS;
                break;
            }
            while (xQueueReceive(meter_queue, &md, 0) == pdTRUE) { }

            {
                uint8_t lpp[CAYENNE_LPP_MAX_SIZE];
                size_t lpp_len = cayennelpp_encode(lpp, sizeof(lpp), &md);
                if (lpp_len != 32) {
                    ESP_LOGW(TAG, "Unexpected payload length %u, skipping TX", (unsigned)lpp_len);
                    next_tx_at = now + SEND_RETRY_MS;
                    break;
                }
                char hex[65];
                bytes_to_hex(lpp, lpp_len, hex);
                ESP_LOGI(TAG, "CayenneLPP (%d bytes): %s", (int)lpp_len, hex);
                /* Drain downlinks that arrived during the Modbus reads. */
                drain_async();
                if (rak3172_send_hex(&rak, hex) != ESP_OK) {
                    ESP_LOGW(TAG, "AT+SEND not accepted");
                    send_fail();
                    break;
                }
            }
            lora_state = SENDING;
            send_start = now_ms();
            break;

        case SENDING:
            if (now_ms() - send_start > SEND_TIMEOUT_MS) {
                ESP_LOGW(TAG, "No TX_DONE from module");
                send_fail();
                break;
            }
            {
                char line[160];
                if (rak3172_read_line(&rak, line, sizeof(line), 100) != ESP_OK) break;
                if (line[0] == '\0') break;
                ESP_LOGI(TAG, "<- %s", line);
                if (strstr(line, "TX_DONE")) {
                    ESP_LOGI(TAG, "+++ Message sent successfully (TX_DONE) +++");
                    send_retries = 0;
                    lora_state = LISTENING;
                    send_start = now_ms();
                } else if (strstr(line, "TX_FAIL") || strstr(line, "ERROR") ||
                           strstr(line, "AT_BUSY") || strstr(line, "AT_PARAM")) {
                    ESP_LOGW(TAG, "Send failed: %s", line);
                    send_fail();
                } else if (strstr(line, "OK")) {
                    ESP_LOGI(TAG, "AT+SEND accepted, awaiting TX_DONE...");
                } else {
                    handle_downlink(line);
                }
            }
            break;

        case LISTENING:
            if (now_ms() - send_start > SEND_TIMEOUT_MS) {
                ESP_LOGI(TAG, "Listen window closed");
                lora_state = IDLE;
                break;
            }
            {
                char line[160];
                if (rak3172_read_line(&rak, line, sizeof(line), 100) == ESP_OK &&
                    line[0] != '\0') {
                    handle_downlink(line);
                }
            }
            break;
        }

        vTaskDelay(pdMS_TO_TICKS(100));
    }
}
