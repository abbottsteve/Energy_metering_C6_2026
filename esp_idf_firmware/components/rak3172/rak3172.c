#include <string.h>
#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/uart.h"
#include "driver/gpio.h"
#include "rak3172.h"

#define LORA_BUF_SIZE 512

esp_err_t rak3172_init(rak3172_t *ctx, const rak3172_config_t *config)
{
    if (!ctx || !config) return ESP_ERR_INVALID_ARG;
    memset(ctx, 0, sizeof(rak3172_t));
    
    ctx->uart_num = config->uart_num;
    ctx->reset_pin = config->reset_pin;

    uart_config_t uart_config = {
        .baud_rate = config->baud_rate,
        .data_bits = UART_DATA_8_BITS,
        .parity = UART_PARITY_DISABLE,
        .stop_bits = UART_STOP_BITS_1,
        .flow_ctrl = UART_HW_FLOWCTRL_DISABLE,
        .source_clk = UART_SCLK_DEFAULT,
    };

    ESP_ERROR_CHECK(uart_driver_install(config->uart_num, 512, 0, 0, NULL, 0));
    ESP_ERROR_CHECK(uart_param_config(config->uart_num, &uart_config));
    ESP_ERROR_CHECK(uart_set_pin(config->uart_num, config->tx_pin, config->rx_pin, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE));

    gpio_config_t io_conf = {
        .pin_bit_mask = (1ULL << config->reset_pin),
        .mode = GPIO_MODE_OUTPUT,
        .pull_up_en = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    gpio_config(&io_conf);
    gpio_set_level(config->reset_pin, 1);

    return ESP_OK;
}

void rak3172_deinit(rak3172_t *ctx)
{
    if (ctx) {
        uart_driver_delete(ctx->uart_num);
        memset(ctx, 0, sizeof(rak3172_t));
    }
}

esp_err_t rak3172_reset(rak3172_t *ctx)
{
    if (!ctx) return ESP_ERR_INVALID_ARG;
    gpio_set_level(ctx->reset_pin, 0);
    vTaskDelay(pdMS_TO_TICKS(300));
    gpio_set_level(ctx->reset_pin, 1);
    vTaskDelay(pdMS_TO_TICKS(1500));
    uart_flush(ctx->uart_num);
    return ESP_OK;
}

static esp_err_t uart_read_line(uart_port_t uart_num, char *buf, size_t max_len, uint32_t timeout_ms)
{
    size_t pos = 0;
    TickType_t start = xTaskGetTickCount();
    TickType_t timeout = pdMS_TO_TICKS(timeout_ms);

    while (pos < max_len - 1) {
        if ((xTaskGetTickCount() - xTaskGetTickCount()) >= pdMS_TO_TICKS(timeout_ms)) {
            return ESP_ERR_TIMEOUT;
        }
        char c;
        int len = uart_read_bytes(buf, (uint8_t *)&c, 1, pdMS_TO_TICKS(10));
        // Fix: need proper implementation
        vTaskDelay(pdMS_TO_TICKS(1));
    }
    return ESP_OK;
}

esp_err_t rak3172_send_cmd(rak3172_t *ctx, const char *cmd, char *response, size_t max_len, uint32_t timeout_ms)
{
    if (!ctx || !cmd) return ESP_ERR_INVALID_ARG;
    
    uart_flush(ctx->uart_num);
    uart_write_bytes(ctx->uart_num, cmd, strlen(cmd));
    uart_write_bytes(ctx->uart_num, "\r\n", 2);
    
    if (!response) return ESP_OK;
    
    size_t pos = 0;
    TickType_t start = xTaskGetTickCount();
    TickType_t timeout = pdMS_TO_TICKS(timeout_ms);

    while (pos < max_len - 1) {
        if ((xTaskGetTickCount() - xTaskGetTickCount()) >= pdMS_TO_TICKS(timeout_ms)) {
            return ESP_ERR_TIMEOUT;
        }
        char c;
        int len = uart_read_bytes(ctx->uart_num, (uint8_t *)&c, 1, pdMS_TO_TICKS(10));
        if (len > 0) {
            if (c == '\n') {
                response[pos] = '\0';
                return ESP_OK;
            }
            if (c != '\r') {
                response[pos++] = c;
            }
        } else {
            vTaskDelay(pdMS_TO_TICKS(1));
        }
    }
    response[pos] = '\0';
    return ESP_OK;
}

esp_err_t rak3172_set_config(rak3172_t *ctx)
{
    char resp[64];
    // TODO: implement proper command sending
    return ESP_OK;
}

esp_err_t rak3172_join(rak3172_t *ctx)
{
    return ESP_OK;
}

bool rak3172_is_joined(rak3172_t *ctx)
{
    return false;
}

esp_err_t rak3172_send_data(rak3172_t *ctx, const uint8_t *data, size_t len, bool confirmed)
{
    return ESP_OK;
}

esp_err_t rak3172_read_line(rak3172_t *ctx, char *buf, size_t max_len, uint32_t timeout_ms)
{
    return ESP_OK;
}