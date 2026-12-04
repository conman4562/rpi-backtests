package edu.rpi.backtests.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record CourseSearchResult(
    UUID id,
    String code,
    String name,
    OffsetDateTime createdAt,
    boolean hasBacktests
) {}
