package edu.rpi.backtests.metrics;

import org.springframework.stereotype.Component;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;

import edu.rpi.backtests.repositories.BackTestRepository;

/**
 * App-specific metrics for backtest uploads and admin reviews, on top of the
 * built-in ones Actuator already records (HTTP requests, JVM, database pool).
 *
 * They show up at /actuator/prometheus with Prometheus naming: dots become
 * underscores, counters get a _total suffix and timers report in seconds.
 *
 * <ul>
 * <li>backtests_uploads_total{source="student"|"admin"}: backtests saved
 * after a successful upload</li>
 * <li>backtests_reviews_total{decision="approved"|"rejected"}: admin review
 * decisions</li>
 * <li>backtests_pending: uploads waiting for review right now</li>
 * <li>backtests_r2_upload_seconds_count / _sum / _max: how long putting a
 * file into R2 takes, failed attempts included</li>
 * </ul>
 *
 * Counters start from zero whenever the app restarts; Prometheus's rate() and
 * increase() handle those resets, so query them through one of those.
 */
@Component
public class BackTestMetrics {

  private final Counter studentUploads;
  private final Counter adminUploads;
  private final Counter approvals;
  private final Counter rejections;
  private final Timer r2Uploads;

  public BackTestMetrics(MeterRegistry registry, BackTestRepository backTests) {
    studentUploads = uploadCounter(registry, "student");
    adminUploads = uploadCounter(registry, "admin");
    approvals = reviewCounter(registry, "approved");
    rejections = reviewCounter(registry, "rejected");

    r2Uploads = Timer.builder("backtests.r2.upload")
        .description("Time taken to put an uploaded file into R2")
        .register(registry);

    // Read from the database each time Prometheus scrapes (every 15s), so it
    // stays correct across restarts and with more than one backend instance
    Gauge.builder("backtests.pending", backTests, BackTestRepository::countByApprovedFalse)
        .description("Uploaded backtests waiting for admin review")
        .register(registry);
  }

  /** Call once a student upload has been saved. */
  public void studentUploaded() {
    studentUploads.increment();
  }

  /** Call once an admin (seeding) upload has been saved. */
  public void adminUploaded() {
    adminUploads.increment();
  }

  /** Call once an approval has been applied. */
  public void approved() {
    approvals.increment();
  }

  /** Call once a rejection has deleted the row and its file. */
  public void rejected() {
    rejections.increment();
  }

  /** Runs the R2 upload and records how long it took, even if it throws. */
  public void timeR2Upload(Runnable upload) {
    r2Uploads.record(upload);
  }

  private static Counter uploadCounter(MeterRegistry registry, String source) {
    return Counter.builder("backtests.uploads")
        .description("Backtests saved after a successful upload")
        .tag("source", source)
        .register(registry);
  }

  private static Counter reviewCounter(MeterRegistry registry, String decision) {
    return Counter.builder("backtests.reviews")
        .description("Admin review decisions on uploaded backtests")
        .tag("decision", decision)
        .register(registry);
  }
}
