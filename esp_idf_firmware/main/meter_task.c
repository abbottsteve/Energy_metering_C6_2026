#include <string.h>
#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "esp_log.h"
#include "driver/uart.h"
#include "driver/gpio.h"
#include "meter_task.h"
#include "common.h"
#include "modbus_rtu.h"

static const char *TAG = "METER_TASK";

#define MODBUS_UART_NUM           CONFIG_METER_UART_NUM
#define MODBUS_TX_PIN             CONFIG_METER_TX_PIN
#define MODBUS_RX_PIN             CONFIG_METER_RX_PIN
#define MODBUS_BAUD_RATE          9600

#define METER_SLAVE_ID            1
#define REG_START                 0x0000
#define REG_COUNT                 9

static modbus_rtu_t modbus_ctx;

esp_err_t meter_task_init(void)
{
    modbus_rtu_config_t config = {
        .uart_num = MODBUS_UART_NUM,
        .tx_pin = MODBUS_TX_PIN,
        .rx_pin = MODBUS_RX_PIN,
        .baud_rate = MODBUS_BAUD_RATE,
        .timeout_ms = CONFIG_METER_READ_TIMEOUT_MS,
        .slave_id = METER_SLAVE_ID,
    };
    
    esp_err_t err = modbus_rtu_init(&modbus_ctx, &config);
    if (err == ESP_OK) {
        ESP_LOGI(TAG, "Modbus UART initialized on UART%d (TX:%d RX:%d)", MODBUS_UART_NUM, MODBUS_TX_PIN, MODBUS_RX_PIN);
    }
    return err;
}

static bool read_all_registers(uint16_t *regs)
{
    int failed = 0;
    for (int i = 0; i < REG_COUNT; i++) {
        uint16_t val;
        esp_err_t err = modbus_rtu_read_holding(&modbus_ctx, REG_START + i, 1, &val);
        if (err == ESP_OK) {
            regs[i] = val;
        } else {
            failed++;
            ESP_LOGW(TAG, "Register 0x%04X read failed: %s", REG_START + i, esp_err_to_name(err));
        }
    }
    return failed < REG_COUNT;
}

static void parse_meter_data(const uint16_t *regs, meter_data_t *data)
{
    data->frequency = (float)regs[0] / 100.0f;
    data->voltage = (float)regs[1] / 10.0f;
    data->current = ((uint32_t)regs[2] << 16 | regs[3]) / 1000.0f;
    data->active_power = ((int32_t)((uint32_t)regs[4] << 16 | regs[5])) / 1000.0f;
    data->reactive_power = ((int32_t)((uint32_t)regs[6] << 16 | regs[7])) / 1000.0f;
    data->apparent_power = ((uint32_t)regs[8] << 16 | regs[9]) / 1000.0f;
    data->power_factor = (float)regs[10] / 1000.0f;
    data->energy = ((uint32_t)regs[11] << 16 | regs[12]) / 100.0f;
    data->valid = true;
}

void meter_task(void *pvParameters)
{
    ESP_LOGI(TAG, "Meter task started");
    meter_task_init();

    uint16_t regs[REG_COUNT];
    meter_data_t data;
    TickType_t last_wake = xTaskGetTickCount();

    while (1) {
        memset(&data, 0, sizeof(data));

        if (read_all_registers(regs)) {
            parse_meter_data(regs, &data);
            ESP_LOGI(TAG, "Meter: %.2fHz %.1fV %.3fA P=%.3fkW E=%.2fkWh",
                     data.frequency, data.voltage, data.current,
                     data.active_power, data.energy);
        } else {
            ESP_LOGW(TAG, "Meter read failed");
        }

        if (xQueueSend(meter_queue, &data, pdMS_TO_TICKS(1000)) != pdTRUE) {
            ESP_LOGW(TAG, "Meter queue full");
        }

        vTaskDelayUntil(&last_wake, pdMS_TO_TICKS(60000));
    }
}