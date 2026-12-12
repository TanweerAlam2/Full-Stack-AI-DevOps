package com.example.taskmanager;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import java.net.URI;
import java.util.List;
@RestController
@RequestMapping("/api/tasks")
public class TaskController {
    private final TaskService service;
    public TaskController(TaskService service) { this.service = service; }
    public record TaskPage(List<Task> content, long totalElements, int totalPages, int page, int size) {}
    @GetMapping
    public TaskPage list(@RequestParam(required = false) TaskStatus status,
        @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        var result = service.list(status, page, size);
        return new TaskPage(result.getContent(), result.getTotalElements(),
            result.getTotalPages(), page, size);
    }
    @GetMapping("/{id}")
    public Task get(@PathVariable long id) { return service.get(id); }
    @PostMapping
    public ResponseEntity<Task> create(@Valid @RequestBody TaskRequest request) {
        var task = service.create(request);
        return ResponseEntity.created(URI.create("/api/tasks/" + task.getId())).body(task);
    }
    @PutMapping("/{id}")
    public Task update(@PathVariable long id, @Valid @RequestBody TaskRequest request) {
        return service.update(id, request);
    }
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable long id) {
        service.delete(id); return ResponseEntity.noContent().build();
    }
}
