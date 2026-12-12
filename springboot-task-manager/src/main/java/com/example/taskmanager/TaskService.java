package com.example.taskmanager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.*;
@Service
@Transactional
public class TaskService {
    private final TaskRepository repository;
    public TaskService(TaskRepository repository) { this.repository = repository; }
    @Transactional(readOnly = true)
    public Page<Task> list(TaskStatus status, int page, int size) {
        if (page < 0 || size < 1 || size > 100)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "page must be >= 0; size must be 1-100");
        var pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "id"));
        return status == null ? repository.findAll(pageable) : repository.findByStatus(status, pageable);
    }
    @Transactional(readOnly = true)
    public Task get(long id) {
        return repository.findById(id).orElseThrow(() ->
            new ResponseStatusException(HttpStatus.NOT_FOUND, "Task not found"));
    }
    public Task create(TaskRequest request) {
        var task = new Task(); task.apply(request); return repository.save(task);
    }
    public Task update(long id, TaskRequest request) {
        var task = get(id); task.apply(request); return repository.save(task);
    }
    public void delete(long id) { repository.delete(get(id)); }
}
