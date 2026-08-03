#pragma once

#include <stdint.h>
#include <stdbool.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "esp_err.h"
#include "meter_types.h"

#define METER_TASK_STACK_SIZE      (4096)
#define LORAWAN_TASK_STACK_SIZE    (6144)
#define METER_TASK_PRIORITY        (5)
#define LORAWAN_TASK_PRIORITY      (6)

#define TX_INTERVAL_MS             (CONFIG_TX_INTERVAL_SEC * 1000)
#define JOIN_RETRY_MS              (CONFIG_JOIN_RETRY_SEC * 1000)
#define METER_READ_TIMEOUT_MS      CONFIG_METER_READ_TIMEOUT_MS
#define MAX_SEND_RETRIES           2
#define SEND_TIMEOUT_MS            18000

extern QueueHandle_t meter_queue;
extern TaskHandle_t meter_task_handle;
extern TaskHandle_t lorawan_task_handle;

esp_err_t nvs_init(void);
esp_err_t nvs_save_joined(bool joined);
esp_err_t nvs_load_joined(bool *joined);