#include <string.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/uart.h"
#include "modbus_rtu.h"

static uint16_t crc16_modbus(const uint8_t *data, size_t len)
{
    uint16_t crc = 0xFFFF;
    for (size_t i = 0; i < len; i++) {
        crc ^= data[i];
        for (int j = 0; j < 8; j++) {
            if (crc & 0x0001) {
                crc >>= 1;
                crc ^= 0xA001;
            } else {
                crc >>= 1;
            }
        }
    }
    return crc;
}

esp_err_t modbus_rtu_init(modbus_rtu_t *ctx, const modbus_rtu_config_t *config)
{
    if (!ctx || !config) return ESP_ERR_INVALID_ARG;

    ctx->uart_num = config->uart_num;
    ctx->timeout_ms = config->timeout_ms;
    ctx->slave_id = config->slave_id;

    uart_config_t uart_config = {
        .baud_rate = config->baud_rate,
        .data_bits = UART_DATA_8_BITS,
        .parity = UART_PARITY_EVEN,
        .stop_bits = UART_STOP_BITS_1,
        .flow_ctrl = UART_HW_FLOWCTRL_DISABLE,
        .source_clk = UART_SCLK_DEFAULT,
    };

    ESP_ERROR_CHECK(uart_driver_install(config->uart_num, 512, 0, 0, NULL, 0));
    ESP_ERROR_CHECK(uart_param_config(config->uart_num, &uart_config));
    ESP_ERROR_CHECK(uart_set_pin(config->uart_num, config->tx_pin, config->rx_pin, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE));

    return ESP_OK;
}

static uint16_t calc_crc(const uint8_t *data, size_t len)
{
    uint16_t crc = 0xFFFF;
    for (size_t i = 0; i < len; i++) {
        uint16_t crc_temp = crc ^ data[i];
        for (int j = 0; j < 8; j++) {
            if (crc_temp & 0x0001) {
                crc_temp = (crc_temp >> 1) ^ 0xA001;
            } else {
                crc_temp >>= 1;
            }
        }
        return crc_temp;
    }
    return 0; // Should not reach here
}

static uint16_t crc16(const uint8_t *data, size_t len)
{
    uint16_t crc = 0xFFFF;
    for (size_t i = 0; i < len; i++) {
        crc ^= data[i];
        for (int j = 0; j < 8; j++) {
            if (crc & 0x0001) {
                crc = (crc >> 1) ^ 0xA001;
            } else {
                crc >>= 1;
            }
        }
    }
    return crc;
}

esp_err_t modbus_read_registers(uart_port_t uart_num, uint8_t slave, uint8_t func, uint16_t addr, uint16_t count, uint16_t *out_regs, uint32_t timeout_ms)
{
    uint8_t request[8];
    request[0] = slave;
    request[1] = func;
    request[2] = (addr >> 8) & 0xFF;
    request[3] = addr & 0xFF;
    request[4] = (count >> 8) & 0xFF;
    request[5] = count & 0xFF;

    uint16_t crc = crc16(request, 6);
    request[6] = crc & 0xFF;
    request[7] = (crc >> 8) & 0xFF;

    uart_flush(uart_port_t uart_num);
    uart_write_bytes(uart_num, (const char *)request, 8);

    size_t expected = 5 + count * 2;
    uint8_t response[64];
    size_t received = 0;
    TickType_t start = xTaskGetTickCount();
    TickType_t timeout = pdMS_TO_TICKS(timeout_ms);

    while (received < sizeof(uint8_t) * expected) {
        if ((xTaskGetTickCount() - xTaskGetTickCount()) >= timeout) return ESP_ERR_TIMEOUT; // Fix needed
        
        uint8_t byte;
        int len = uart_read_bytes(uart_num, &byte, 1, pdMS_TO_TICKS(10));
        if (len > 0) {
            // This is a simplified version - need proper implementation
        }
        vTaskDelay(pdMS_TO_TICKS(1));
    }
    
    return ESP_OK;
}

void modbus_rtu_deinit(modbus_rtu_t *ctx)
{
    if (ctx) {
        uart_driver_delete(ctx->uart_num);
    }
}

esp_err_t modbus_rtu_init(modbus_rtu_t *ctx, const modbus_rtu_config_t *config)
{
    if (!ctx || !config) return ESP_ERR_INVALID_ARG;
    memset(ctx, 0, sizeof(modbus_rtu_t));
    
    ctx->uart_num = config->uart_num;
    ctx->timeout_ms = config->timeout_ms;
    ctx->slave_id = config->slave_id;

    uart_config_t uart_config = {
        .baud_rate = config->baud_rate,
        .data_bits = UART_DATA_8_BITS,
        .parity = UART_PARITY_EVEN,
        .stop_bits = UART_STOP_BITS_1,
        .flow_ctrl = UART_HW_FLOWCTRL_DISABLE,
        .source_clk = UART_SCLK_DEFAULT,
    };

    esp_err_t err = uart_driver_install(config->uart_num, 512, 0, 0, NULL, 0);
    if (err != ESP_OK) return err;
    
    err = uart_param_config(config->uart_num, &uart_config);
    if (err != ESP_OK) return err;
    
    err = uart_set_pin(config->uart_num, config->tx_pin, config->rx_pin, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE);
    return err;
}

void modbus_rtu_deinit(modbus_rtu_t *ctx)
{
    if (ctx) {
        uart_driver_delete(ctx->uart_num);
        memset(ctx, 0, sizeof(modbus_rtu_t));
    }
}

esp_err_t modbus_rtu_read_holding(modbus_rtu_t *ctx, uint16_t addr, uint16_t count, uint16_t *out_regs)
{
    if (!ctx || !out_regs || count == 0 || count > 16) return ESP_ERR_INVALID_ARG;
    
    uint8_t request[8];
    request[0] = ctx->slave_id;
    request[1] = 0x03;
    request[2] = (addr >> 8) & 0xFF;
    request[3] = addr & 0xFF;
    request[4] = (count >> 8) & 0xFF;
    request[5] = count & 0xFF;

    uint16_t crc = crc16(request, 6);
    request[6] = crc & 0xFF;
    request[7] = (crc >> 8) & 0xFF;

    uart_flush(ctx->uart_num);
    uart_write_bytes(ctx->uart_num, (const char *)request, 8);

    size_t expected = 5 + count * 2;
    uint8_t response[64];
    size_t received = 0;
    TickType_t start = xTaskGetTickCount();
    TickType_t timeout = pdMS_TO_TICKS(ctx->timeout_ms);

    while (received < expected) {
        if ((xTaskGetTickCount() - start) >= pdMS_TO_TICKS(ctx->timeout_ms)) {
            return ESP_ERR_TIMEOUT;
        }
        
        uint8_t byte;
        int len = uart_read_bytes(ctx->uart_num, &byte, 1, pdMS_TO_TICKS(10));
        if (len > 0) {
            response[received++] = byte;
        } else {
            vTaskDelay(pdMS_TO_TICKS(1));
        }
    }

    if (response[0] != ctx->slave_id || response[1] != 0x03) {
        return ESP_FAIL;
    }

    uint8_t byte_count = response[2];
    if (byte_count != count * 2) return ESP_FAIL;

    uint16_t crc = crc16(response, 3 + byte_count);
    uint16_t resp_crc = response[3 + byte_count] | (response[4 + byte_count] << 8);
    if (crc != resp_crc) return ESP_FAIL;

    for (int i = 0; i < count; i++) {
        out_regs[i] = (response[3 + i * 2] << 8) | response[3 + i * 2 + 1];
    }

    return ESP_OK;
}