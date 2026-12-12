package com.example.taskmanager;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
@Entity
@Table(name = "tasks")
public class Task {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 200)
    private String title;
    @Column(nullable = false, length = 4000)
    private String description = "";
    @Enumerated(EnumType.STRING) @Column(nullable = false)
    private TaskStatus status = TaskStatus.TODO;
    private LocalDate dueDate;
    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
    protected Task() {}
    public Long getId() { return id; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public TaskStatus getStatus() { return status; }
    public LocalDate getDueDate() { return dueDate; }
    public Instant getCreatedAt() { return createdAt; }
    void apply(TaskRequest request) {
        title = request.title().strip();
        description = request.description() == null ? "" : request.description();
        status = request.status();
        dueDate = request.dueDate();
    }
}
