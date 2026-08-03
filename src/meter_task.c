#include <string.h>
#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "esp_log.h"
#include "meter_task.h"
#include "common.h"
#include "modbus_rtu.h"

static const char *TAG = "METER_TASK";

#define METER_UART_NUM    CONFIG_METER_UART_NUM
#define METER_TX_PIN      CONFIG_METER_TX_PIN
#define METER_RX_PIN      CONFIG_METER_RX_PIN
#define METER_BAUD_RATE   9600
#define METER_SLAVE_ID    1
#define METER_READ_PERIOD_MS 60000

/* Register map of the energy meter:
 *  0x0130 freq, 0x0131 voltage, 0x0139 current, 0x0140 active power,
 *  0x0148 reactive power, 0x0150 apparent power, 0x0158 power factor,
 *  0xA000 total energy, 0xA01E unused spare */
static const uint16_t dev_registry[9] = {
    0x0130, 0x0131, 0x0139, 0x0140, 0x0148, 0x0150, 0x0158, 0xA000, 0xA01E
};
static const uint8_t dev_registry_len[9] = { 1, 1, 2, 2, 2, 2, 1, 2, 2 };
#define REG_COUNT 9

static uint32_t regs[REG_COUNT];
static modbus_rtu_t modbus_ctx;

esp_err_t meter_task_init(void)
{
    modbus_rtu_config_t config = {
        .uart_num = METER_UART_NUM,
        .tx_pin = METER_TX_PIN,
        .rx_pin = METER_RX_PIN,
        .baud_rate = METER_BAUD_RATE,
        .timeout_ms = CONFIG_METER_READ_TIMEOUT_MS,
        .slave_id = METER_SLAVE_ID,
    };
    esp_err_t err = modbus_rtu_init(&modbus_ctx, &config);
    if (err == ESP_OK) {
        ESP_LOGI(TAG, "Modbus RTU on UART%d TX=%d RX=%d", METER_UART_NUM, METER_TX_PIN, METER_RX_PIN);
    }
    return err;
}

static uint8_t read_all_registers(void)
{
    uint8_t failed = 0;
    uint16_t tmp[2];

    for (int i = 0; i < REG_COUNT; i++) {
        esp_err_t err = modbus_rtu_read_holding(&modbus_ctx, dev_registry[i],
                                                dev_registry_len[i], tmp);
        if (err == ESP_OK) {
            if (dev_registry_len[i] == 2) {
                regs[i] = ((uint32_t)tmp[0] << 16) | tmp[1];
            } else {
                regs[i] = tmp[0];
            }
            vTaskDelay(pdMS_TO_TICKS(500));
        } else {
            failed++;
            ESP_LOGW(TAG, "Reg 0x%04X fail: %s", dev_registry[i], esp_err_to_name(err));
            vTaskDelay(pdMS_TO_TICKS(1000));
        }
    }
    return failed;
}

static void parse_meter_data(meter_data_t *data)
{
    data->frequency = regs[0] / 100.0f;
    data->voltage = regs[1] / 100.0f;
    data->current = regs[2] / 1000.0f;
    data->active_power = regs[3] / 1000.0f;
    data->reactive_power = regs[4] / 1000.0f;
    data->apparent_power = regs[5] / 1000.0f;
    data->power_factor = regs[6] / 1000.0f;
    data->energy = regs[7] / 100.0f;
}

void meter_task(void *pvParameters)
{
    ESP_LOGI(TAG, "Meter task started");
    meter_task_init();

    meter_data_t data;
    TickType_t last_wake = xTaskGetTickCount();

    while (1) {
        memset(&data, 0, sizeof(data));
        uint8_t failed = read_all_registers();
        if (failed) {
            ESP_LOGW(TAG, "%u/%d registers failed - keeping last good values", failed, REG_COUNT);
        }
        parse_meter_data(&data);
        data.failed_registers = failed;
        /* A completely dead bus on first boot is the only case that blocks
         * the first uplink; partial reads keep last-known-good values. */
        data.valid = failed < REG_COUNT;

        ESP_LOGI(TAG, "%.2fHz %.1fV %.3fA P=%.3fkW Q=%.3fkVAr S=%.3fkVA PF=%.3f E=%.2fkWh",
                 data.frequency, data.voltage, data.current,
                 data.active_power, data.reactive_power, data.apparent_power,
                 data.power_factor, data.energy);

        if (xQueueSend(meter_queue, &data, pdMS_TO_TICKS(1000)) != pdTRUE) {
            ESP_LOGW(TAG, "Meter queue full");
        }

        vTaskDelayUntil(&last_wake, pdMS_TO_TICKS(METER_READ_PERIOD_MS));
    }
}
