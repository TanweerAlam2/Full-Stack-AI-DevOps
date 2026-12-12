package com.example.taskmanager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import jakarta.validation.Validator;
import static org.assertj.core.api.Assertions.*;
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:testdb", "spring.jpa.hibernate.ddl-auto=create-drop"})
@Transactional
class TaskServiceTest {
    @Autowired TaskService service;
    @Autowired Validator validator;
    @Test void createsReadsUpdatesAndDeletes() {
        var task = service.create(new TaskRequest("  First task  ", "", TaskStatus.TODO, null));
        assertThat(task.getId()).isNotNull();
        assertThat(service.get(task.getId()).getTitle()).isEqualTo("First task");
        service.update(task.getId(), new TaskRequest("Updated", "Details", TaskStatus.DONE, null));
        assertThat(service.get(task.getId()).getStatus()).isEqualTo(TaskStatus.DONE);
        service.delete(task.getId());
        assertThatThrownBy(() -> service.get(task.getId())).isInstanceOf(ResponseStatusException.class);
    }
    @Test void filtersByStatus() {
        service.create(new TaskRequest("Todo", "", TaskStatus.TODO, null));
        service.create(new TaskRequest("Done", "", TaskStatus.DONE, null));
        assertThat(service.list(TaskStatus.DONE, 0, 20).getTotalElements()).isEqualTo(1);
    }
    @Test void rejectsInvalidPagination() {
        assertThatThrownBy(() -> service.list(null, -1, 20)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.list(null, 0, 101)).isInstanceOf(ResponseStatusException.class);
    }
    @Test void rejectsInvalidRequestFields() {
        assertThat(validator.validate(new TaskRequest(" ", "", null, null))).hasSize(2);
    }
}
