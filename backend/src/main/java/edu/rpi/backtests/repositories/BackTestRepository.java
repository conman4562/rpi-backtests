package edu.rpi.backtests.repositories;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import edu.rpi.backtests.models.BackTest;

public interface BackTestRepository extends JpaRepository<BackTest, UUID> {
  List<BackTest> findByCourseId(UUID courseId);
  List<BackTest> findByCourseCode(String courseCode);
  Optional<BackTest> findByFileKey(String fileKey);
  List<BackTest> findByApprovedFalse();
  List<BackTest> findByCourseCodeAndApprovedTrue(String code);
<<<<<<< Updated upstream
=======

  @Query("select distinct b.course.id from BackTest b where b.approved = true and b.course.id in :courseIds")
  Set<UUID> findCourseIdsWithApprovedBacktests(@Param("courseIds") List<UUID> courseIds);

  @Query("select distinct b.course.code from BackTest b where b.approved = true")
  List<String> findCourseCodesWithApprovedBacktests();
>>>>>>> Stashed changes
}
