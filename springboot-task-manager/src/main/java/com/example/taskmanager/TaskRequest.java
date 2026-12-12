package com.example.taskmanager;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
public record TaskRequest(
    @NotBlank @Size(max = 200) String title,
    @Size(max = 4000) String description,
    @NotNull TaskStatus status,
    LocalDate dueDate
) {}
