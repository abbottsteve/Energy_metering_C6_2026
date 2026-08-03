#include <string.h>
#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/uart.h"
#include "driver/gpio.h"
#include "esp_log.h"
#include "rak3172.h"

static const char *TAG = "RAK3172";

#define RX_BUF_SIZE 512

static void trim(char *s)
{
    size_t len = strlen(s);
    while (len > 0 && (s[len - 1] == '\r' || s[len - 1] == '\n' || s[len - 1] == ' ')) {
        s[--len] = '\0';
    }
    size_t start = 0;
    while (s[start] == ' ') start++;
    if (start > 0) {
        memmove(s, s + start, len - start + 1);
    }
}

static esp_err_t uart_install(rak3172_t *ctx)
{
    uart_config_t uart_config = {
        .baud_rate = ctx->baud_rate,
        .data_bits = UART_DATA_8_BITS,
        .parity = UART_PARITY_DISABLE,
        .stop_bits = UART_STOP_BITS_1,
        .flow_ctrl = UART_HW_FLOWCTRL_DISABLE,
        .source_clk = UART_SCLK_DEFAULT,
    };
    esp_err_t err = uart_driver_install(ctx->uart_num, RX_BUF_SIZE, 0, 0, NULL, 0);
    if (err != ESP_OK) return err;
    err = uart_param_config(ctx->uart_num, &uart_config);
    if (err != ESP_OK) return err;
    return uart_set_pin(ctx->uart_num, ctx->tx_pin, ctx->rx_pin,
                        UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE);
}

esp_err_t rak3172_init(rak3172_t *ctx, const rak3172_config_t *config)
{
    if (!ctx || !config) return ESP_ERR_INVALID_ARG;
    memset(ctx, 0, sizeof(rak3172_t));
    ctx->uart_num = config->uart_num;
    ctx->tx_pin = config->tx_pin;
    ctx->rx_pin = config->rx_pin;
    ctx->reset_pin = config->reset_pin;
    ctx->baud_rate = config->baud_rate;

    gpio_config_t io_conf = {
        .pin_bit_mask = (1ULL << config->reset_pin),
        .mode = GPIO_MODE_OUTPUT,
        .pull_up_en = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    esp_err_t err = gpio_config(&io_conf);
    if (err != ESP_OK) return err;
    gpio_set_level(config->reset_pin, 1);

    err = uart_install(ctx);
    if (err != ESP_OK) return err;
    vTaskDelay(pdMS_TO_TICKS(500));
    uart_flush(ctx->uart_num);
    return ESP_OK;
}

void rak3172_deinit(rak3172_t *ctx)
{
    if (ctx) {
        uart_driver_delete(ctx->uart_num);
        memset(ctx, 0, sizeof(rak3172_t));
    }
}

/* Hardware reset (active low). Re-installs the UART driver afterwards to
 * clear any RX FIFO lockup (equivalent to a Serial.end()/begin() cycle). */
esp_err_t rak3172_hw_reset(rak3172_t *ctx)
{
    if (!ctx) return ESP_ERR_INVALID_ARG;
    gpio_set_level(ctx->reset_pin, 0);
    vTaskDelay(pdMS_TO_TICKS(100));
    gpio_set_level(ctx->reset_pin, 1);
    uart_driver_delete(ctx->uart_num);
    esp_err_t err = uart_install(ctx);
    if (err != ESP_OK) return err;
    vTaskDelay(pdMS_TO_TICKS(3000));
    uart_flush(ctx->uart_num);
    return ESP_OK;
}

esp_err_t rak3172_read_line(rak3172_t *ctx, char *buf, size_t max_len, uint32_t timeout_ms)
{
    if (!ctx || !buf || max_len == 0) return ESP_ERR_INVALID_ARG;

    size_t pos = 0;
    TickType_t start = xTaskGetTickCount();
    TickType_t timeout = pdMS_TO_TICKS(timeout_ms);

    while (pos < max_len - 1) {
        if ((xTaskGetTickCount() - start) >= timeout) {
            if (pos == 0) return ESP_ERR_TIMEOUT;
            break;
        }
        char c;
        int len = uart_read_bytes(ctx->uart_num, (uint8_t *)&c, 1, pdMS_TO_TICKS(50));
        if (len > 0) {
            if (c == '\n') break;
            if (c != '\r') buf[pos++] = c;
        }
    }
    buf[pos] = '\0';
    return ESP_OK;
}

/* Send a command and return the first response line that is not the echoed
 * command. RUI4 on RAK3172 echoes the command before answering. */
esp_err_t rak3172_send_cmd(rak3172_t *ctx, const char *cmd, char *response, size_t max_len, uint32_t timeout_ms)
{
    if (!ctx || !cmd) return ESP_ERR_INVALID_ARG;

    uart_flush(ctx->uart_num);
    int written = uart_write_bytes(ctx->uart_num, cmd, strlen(cmd));
    if (written < 0) return ESP_FAIL;
    written = uart_write_bytes(ctx->uart_num, "\r\n", 2);
    if (written != 2) return ESP_FAIL;

    if (!response || max_len == 0) return ESP_OK;

    TickType_t start = xTaskGetTickCount();
    TickType_t timeout = pdMS_TO_TICKS(timeout_ms);

    for (;;) {
        if ((xTaskGetTickCount() - start) >= timeout) {
            return ESP_ERR_TIMEOUT;
        }
        char line[128];
        esp_err_t err = rak3172_read_line(ctx, line, sizeof(line), 1000);
        if (err != ESP_OK && line[0] == '\0') continue;

        trim(line);
        if (line[0] == '\0') continue;
        if (strcmp(line, cmd) == 0) continue;

        size_t len = strlen(line);
        if (len >= max_len) len = max_len - 1;
        memcpy(response, line, len);
        response[len] = '\0';
        return ESP_OK;
    }
}

/* Explicit module configuration. CFM/CLASS/ADR persist in the module NV, but
 * setting them on every boot guarantees a known state. */
esp_err_t rak3172_set_config(rak3172_t *ctx)
{
    char resp[64];
    esp_err_t err;

    err = rak3172_send_cmd(ctx, "AT+CFM=0", resp, sizeof(resp), 2000);
    if (err != ESP_OK) return err;
    err = rak3172_send_cmd(ctx, "AT+CLASS=C", resp, sizeof(resp), 2000);
    if (err != ESP_OK) return err;
    err = rak3172_send_cmd(ctx, "AT+ADR=0", resp, sizeof(resp), 2000);
    if (err != ESP_OK) return err;

    err = rak3172_send_cmd(ctx, "AT+CFM=?", resp, sizeof(resp), 2000);
    if (err == ESP_OK) {
        ESP_LOGI(TAG, "CFM confirmed: %s", resp);
    }
    return ESP_OK;
}

esp_err_t rak3172_join(rak3172_t *ctx, uint32_t timeout_ms)
{
    char resp[64];
    esp_err_t err = rak3172_send_cmd(ctx, "AT+JOIN", resp, sizeof(resp), 3000);
    if (err != ESP_OK) return err;
    ESP_LOGI(TAG, "AT+JOIN accepted: %s", resp);

    TickType_t start = xTaskGetTickCount();
    TickType_t timeout = pdMS_TO_TICKS(timeout_ms);

    while ((xTaskGetTickCount() - start) < timeout) {
        char line[128];
        if (rak3172_read_line(ctx, line, sizeof(line), 1000) != ESP_OK) continue;
        trim(line);
        if (line[0] == '\0') continue;
        ESP_LOGI(TAG, "<- %s", line);
        if (strstr(line, "JOINED")) return ESP_OK;
        if (strstr(line, "JOIN_FAIL") || strstr(line, "ERROR")) return ESP_FAIL;
    }
    return ESP_FAIL;
}

/* RUI4 answers AT+NJS=? with an echo-style "AT+NJS=<0|1>" line. Read raw
 * lines and match the value; a second query confirms a healthy session. */
bool rak3172_is_joined(rak3172_t *ctx)
{
    for (int attempt = 0; attempt < 2; attempt++) {
        uart_flush(ctx->uart_num);
        uart_write_bytes(ctx->uart_num, "AT+NJS=?\r\n", strlen("AT+NJS=?\r\n"));
        TickType_t start = xTaskGetTickCount();
        while ((xTaskGetTickCount() - start) < pdMS_TO_TICKS(1500)) {
            char line[64];
            if (rak3172_read_line(ctx, line, sizeof(line), 200) != ESP_OK) continue;
            if (strstr(line, "NJS=1")) return true;
            if (strstr(line, "NJS=0")) return false;
        }
        vTaskDelay(pdMS_TO_TICKS(200));
    }
    return false;
}

esp_err_t rak3172_send_hex(rak3172_t *ctx, const char *hex)
{
    char cmd[200];
    snprintf(cmd, sizeof(cmd), "AT+SEND=1:%s", hex);
    char resp[64];
    esp_err_t err = rak3172_send_cmd(ctx, cmd, resp, sizeof(resp), 3000);
    if (err != ESP_OK) return err;
    return (strstr(resp, "OK") != NULL) ? ESP_OK : ESP_FAIL;
}
