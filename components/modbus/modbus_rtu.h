#pragma once

#include <stdint.h>
#include <stdbool.h>
#include "esp_err.h"
#include "driver/uart.h"

#define MODBUS_MAX_REGS 16

typedef struct {
    uart_port_t uart_num;
    int tx_pin;
    int rx_pin;
    uint32_t baud_rate;
    uint32_t timeout_ms;
    uint8_t slave_id;
} modbus_rtu_config_t;

typedef struct {
    uart_port_t uart_num;
    uint32_t timeout_ms;
    uint8_t slave_id;
} modbus_rtu_t;

esp_err_t modbus_rtu_init(modbus_rtu_t *ctx, const modbus_rtu_config_t *config);
esp_err_t modbus_rtu_read_holding(modbus_rtu_t *ctx, uint16_t addr, uint16_t count, uint16_t *out_regs);
esp_err_t modbus_rtu_read_input(modbus_rtu_t *ctx, uint16_t addr, uint16_t count, uint16_t *out_regs);
void modbus_rtu_deinit(modbus_rtu_t *ctx);
