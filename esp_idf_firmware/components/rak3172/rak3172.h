#pragma once

#include <stdint.h>
#include <stdbool.h>
#include "esp_err.h"

typedef struct {
    uart_port_t uart_num;
    int tx_pin;
    int rx_pin;
    int reset_pin;
    uint32_t baud_rate;
} rak3172_config_t;

typedef struct {
    uart_port_t uart_num;
    int reset_pin;
} rak3172_t;

esp_err_t rak3172_init(rak3172_t *ctx, const rak3172_config_t *config);
void rak3172_deinit(rak3172_t *ctx);
esp_err_t rak3172_reset(rak3172_t *ctx);
esp_err_t rak3172_send_cmd(rak3172_t *ctx, const char *cmd, char *response, size_t max_len, uint32_t timeout_ms);
esp_err_t rak3172_set_config(rak3172_t *ctx);
esp_err_t rak3172_join(rak3172_t *ctx);
bool rak3172_is_joined(rak3172_t *ctx);
esp_err_t rak3172_send_data(rak3172_t *ctx, const uint8_t *data, size_t len, bool confirmed);
esp_err_t rak3172_read_line(rak3172_t *ctx, char *buf, size_t max_len, uint32_t timeout_ms);