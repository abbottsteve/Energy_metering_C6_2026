#pragma once

#include <stdint.h>
#include <stdbool.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "esp_err.h"

#define METER_TASK_STACK_SIZE      (4096)
#define LORAWAN_TASK_STACK_SIZE    (6144)
#define METER_TASK_PRIORITY        (5)
#define LORAWAN_TASK_PRIORITY      (6)

#define TX_INTERVAL_MS             (CONFIG_TX_INTERVAL_SEC * 1000)
#define JOIN_RETRY_MS              (CONFIG_JOIN_RETRY_SEC * 1000)
#define METER_READ_TIMEOUT_MS      CONFIG_METER_READ_TIMEOUT_MS
#define MAX_SEND_RETRIES           2
#define SEND_TIMEOUT_MS            18000

#define CAYENNE_LPP_MAX_SIZE       64

typedef struct {
    float frequency;
    float voltage;
    float current;
    float active_power;
    float reactive_power;
    float apparent_power;
    float power_factor;
    float energy;
    uint8_t failed_registers;
    bool valid;
} meter_data_t;

typedef enum {
    LORA_IDLE,
    LORA_JOINING,
    LORA_SENDING,
    LORA_LISTENING,
    LORA_RESETTING
} lorawan_state_t;

typedef struct {
    meter_data_t data;
    bool has_data;
    SemaphoreHandle_t mutex;
} meter_queue_t;

typedef struct {
    uint8_t payload[CAYENNE_LPP_MAX_SIZE];
    size_t len;
    bool confirmed;
} lorawan_tx_t;

extern QueueHandle_t meter_queue;
extern QueueHandle_t lorawan_tx_queue;
extern TaskHandle_t meter_task_handle;
extern TaskHandle_t lorawan_task_handle;
extern SemaphoreHandle_t nvs_mutex;

esp_err_t nvs_init(void);
esp_err_t nvs_save_joined(bool joined);
esp_err_t nvs_load_joined(bool *joined);