package edu.rpi.backtests.services;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import edu.rpi.backtests.repositories.CourseRepository;
import edu.rpi.backtests.dto.CourseSearchResult;
import edu.rpi.backtests.models.Course;
import edu.rpi.backtests.repositories.BackTestRepository;

@Service
public class CourseService {
  private final CourseRepository courses;
  private final BackTestRepository backTests;
  private final Logger logger = LoggerFactory.getLogger(CourseService.class);

  public CourseService(CourseRepository courses, BackTestRepository backTests) {
    this.courses = courses;
    this.backTests = backTests;
  }

  public List<CourseSearchResult> getCourses(String query) {
    List<Course> matches = courses.findByCodeContainingIgnoreCaseOrNameContainingIgnoreCase(query, query);
    if (matches.isEmpty()) return List.of();

    Set<UUID> coursesWithBacktests = backTests.findCourseIdsWithApprovedBacktests(
        matches.stream().map(Course::getId).toList()
    );
    return matches.stream().map(course -> new CourseSearchResult(
        course.getId(), course.getCode(), course.getName(), course.getCreatedAt(),
        coursesWithBacktests.contains(course.getId())
    )).toList();
  }

  public Course uploadCourse(String code, String name) {
    if (courses.findByCode(code).isPresent()) {
      logger.error("Course with code {} already exists", code);
      throw new IllegalArgumentException("Course with code " + code + " already exists");
    }
    Course course = courses.save(new Course(code, name));
    logger.info("Created new course: {}", course.getId());
    return course;
  }
}
