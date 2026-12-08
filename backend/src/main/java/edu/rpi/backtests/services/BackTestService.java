package edu.rpi.backtests.services;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;
import java.util.UUID;

import edu.rpi.backtests.dto.BacktestRequestObject;
import edu.rpi.backtests.metrics.BackTestMetrics;
import edu.rpi.backtests.models.BackTest;
import edu.rpi.backtests.models.Course;
import edu.rpi.backtests.models.Semester;
import edu.rpi.backtests.models.TestState;
import edu.rpi.backtests.repositories.BackTestRepository;
import edu.rpi.backtests.repositories.CourseRepository;
import edu.rpi.backtests.storage.CloudflareR2Client;

@Service
public class BackTestService {
  private final BackTestRepository backTests;
  private final CourseRepository courses;
  private final CloudflareR2Client r2;
  private final BackTestMetrics metrics;
  private final Logger logger = LoggerFactory.getLogger(BackTestService.class);
  
  public BackTestService(BackTestRepository backTests, CourseRepository courses, CloudflareR2Client r2,
      BackTestMetrics metrics) {
    this.backTests = backTests;
    this.courses = courses;
    this.r2 = r2;
    this.metrics = metrics;
  }

  public List<BackTest> getTestsForCourse(UUID courseId) {
    return backTests.findByCourseId(courseId);
  }

  public List<BackTest> getTestsForCourse(String courseCode) {
    return backTests.findByCourseCodeAndApprovedTrue(courseCode);
  }

  public String getUrl(UUID testId, String disposition) {
    BackTest test = backTests.findById(testId)
        .filter(backtest -> Boolean.TRUE.equals(backtest.getApproved()))
        .orElseThrow(() -> {
          logger.error("No backtest with id: {}", testId);
          return new NoSuchElementException("No backtest with id: " + testId);
        });

    String downloadUrl = r2.getDownloadUrl((test.getFileKey()), disposition);
    logger.info("Download URL for backtest with id: {}", testId);
    return downloadUrl;
  }

  public BackTest studentUpload(MultipartFile file, BacktestRequestObject testMetadata) throws IOException {
    Course course = courses.findByCode(testMetadata.courseCode())
        .orElseGet(() -> {
          logger.info("Course not found, creating new course: {}", testMetadata.courseCode());
          return courses.save(new Course(testMetadata.courseCode(), testMetadata.courseCode()));
        });
    BackTest test = new BackTest(
        course,
        testMetadata.semester(),
        testMetadata.professor(),
        testMetadata.state(),
        testMetadata.year(),
        testMetadata.uploader(),
        testMetadata.anonymous(),
        testMetadata.testType());
    putInR2(file, test);
    BackTest savedTest = backTests.save(test);
    logger.info("Saved new backtest: {}", savedTest.getId());
    metrics.studentUploaded();
    return savedTest;
  }

  /**
   * Creates a backtest from an uploaded file whose name follows
   * COURSE_PROFESSOR_YYYYMM_TESTTYPE_STATE_ID.pdf, e.g.
   * MATH-4800_William-D-Henshaw_202009_EXAM-1_SOLUTION_5d109c65.pdf.
   * The file is stored in R2 under COURSE_<backtest id>.
   */
  public BackTest adminUpload(MultipartFile file, String uploader, Boolean anonymous) throws IOException {
    ParsedFileName parsed = parseFileName(file.getOriginalFilename());

    // TODO: course names aren't in the file name; the code stands in until a real
    // name is set
    Course course = courses.findByCode(parsed.courseCode())
        .orElseGet(() -> {
          logger.info("Course not found, creating new course: {}", parsed.courseCode());
          return courses.save(new Course(parsed.courseCode(), parsed.courseCode()));
        });

    BackTest test = new BackTest(course, parsed.semester(), parsed.professor(), parsed.state(),
        parsed.year(), uploader, anonymous, parsed.testType());

    putInR2(file, test);
    BackTest savedTest = backTests.save(test);
    logger.info("Saved new backtest: {}", savedTest.getId());
    metrics.adminUploaded();
    return savedTest;
  }

  // Shared by both uploads; the timer records how long R2 takes, failures included
  private void putInR2(MultipartFile file, BackTest test) throws IOException {
    byte[] data = file.getBytes();
    metrics.timeR2Upload(
        () -> r2.putObject(file.getOriginalFilename(), test.getFileKey(), file.getContentType(), data));
    logger.info("Uploaded file to R2 with key: {}", test.getFileKey());
  }

  private record ParsedFileName(String courseCode, String professor, Integer year, Semester semester,
      String testType, TestState state) {
  }

  private ParsedFileName parseFileName(String fileName) {
    if (fileName == null || !fileName.toLowerCase(Locale.ROOT).endsWith(".pdf")) {
      throw new IllegalArgumentException("Expected a PDF filename");
    }
    String base = fileName.substring(0, fileName.length() - 4);
    String[] parts = base.split("_", -1);
    if (parts.length != 6) {
      logger.error("Expected COURSE_PROFESSOR_YYYYMM_TESTTYPE_STATE_ID, got: {}", fileName);
      throw new IllegalArgumentException(
          "Expected COURSE_PROFESSOR_YYYYMM_TESTTYPE_STATE_ID, got: " + fileName);
    }
    for (String part : parts) {
      if (part.isBlank()) {
        logger.error("Filename fields must not be empty: {}", fileName);
        throw new IllegalArgumentException("Filename fields must not be empty: " + fileName);
      }
    }
    // parts[5] identifies the source file; database IDs are generated separately.

    String courseCode = parts[0];
    if (isUnknown(courseCode)) {
      logger.error("Course is UNKNOWN; review this file before uploading: {}", fileName);
      throw new IllegalArgumentException("Course is UNKNOWN; review this file before uploading");
    }
    if (!courseCode.matches("[A-Z]{2,4}-[0-9]{4}")) {
      logger.error("Expected a course code in the format XXXX-YYYY, got: {}", courseCode);
      throw new IllegalArgumentException("Expected a course code such as CSCI-1100, got: " + courseCode);
    }

    TestState state = switch (parts[4].toUpperCase(Locale.ROOT)) {
      case "BLANK" -> TestState.BLANK;
      case "SOLUTION" -> TestState.SOLUTION;
      case "USERFILLED", "FILLED" -> TestState.FILLED;
      case "UNKNOWN" -> {
        logger.error("State is UNKNOWN; review this file before uploading: {}", fileName);
        throw new IllegalArgumentException("State is UNKNOWN; review this file before uploading");
      }
      default -> throw new IllegalArgumentException("Unknown exam state: " + parts[4]);
    };

    String professor = null;
    if (!isUnknown(parts[1])) {
      String[] name = parts[1].split("-", 3);
      if (name.length != 3 || name[0].isBlank() || name[2].isBlank()
          || !name[1].matches("@|[A-Z]{1,3}")) {
        logger.error("Expected professor as Firstname-Middleinitial-Lastname, got: {}", parts[1]);
        throw new IllegalArgumentException("Expected professor as Firstname-Middleinitial-Lastname, got: " + parts[1]);
      }
      professor = name[0] + (name[1].equals("@") ? " " : " " + name[1] + " ") + name[2];
    }

    Integer year = null;
    Semester semester = null;
    if (!isUnknown(parts[2])) {
      if (!parts[2].matches("[0-9]{6}")) {
        logger.error("Expected term as YYYYMM, got: {}", parts[2]);
        throw new IllegalArgumentException("Expected term as YYYYMM, got: " + parts[2]);
      }
      year = Integer.parseInt(parts[2].substring(0, 4));
      semester = switch (parts[2].substring(4)) {
        case "01" -> Semester.SPRING;
        case "05" -> Semester.SUMMER;
        case "09" -> Semester.FALL;
        default -> {
          logger.error("Unknown term month in: {}", parts[2]);
          throw new IllegalArgumentException("Unknown term month in: " + parts[2]);
        }
      };
    }

    String testType = isUnknown(parts[3]) ? null : parts[3];
    logger.info("Parsed file name: {}", fileName);
    return new ParsedFileName(courseCode, professor, year, semester, testType, state);
  }

  private boolean isUnknown(String value) {
    return value.equalsIgnoreCase("unknown");
  }
}
