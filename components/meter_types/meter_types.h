#pragma once

#include <stdint.h>
#include <stdbool.h>

#define CAYENNE_LPP_MAX_SIZE 64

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
