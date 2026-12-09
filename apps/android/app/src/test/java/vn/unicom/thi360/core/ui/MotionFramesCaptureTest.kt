package vn.unicom.thi360.core.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.github.takahirom.roborazzi.captureRoboImage
import java.io.File
import java.math.BigDecimal
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import vn.unicom.thi360.core.preferences.AppLocale
import vn.unicom.thi360.core.preferences.AppPreferences
import vn.unicom.thi360.core.preferences.ThemeMode
import vn.unicom.thi360.core.theme.Thi360Theme
import vn.unicom.thi360.feature.result.ResultFormat
import vn.unicom.thi360.feature.result.ResultIcons

/**
 * On-demand frame capture test for motion verification (start / mid / end) using
 * `mainClock.autoAdvance = false` + `advanceTimeBy(...)`.
 *
 * Skipped during regular unit/Roborazzi runs unless `THI360_CAPTURE_MOTION_FRAMES=true`
 * is passed in the environment, and writes strictly into the external frames directory (never `src/test/snapshots`).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w412dp-h420dp-xhdpi")
class MotionFramesCaptureTest {

    @get:Rule
    val composeRule = createComposeRule()

    private fun framePath(fileName: String): String {
        val enabled = System.getenv("THI360_CAPTURE_MOTION_FRAMES") == "true"
        assumeTrue("Set THI360_CAPTURE_MOTION_FRAMES=true to capture motion frames", enabled)
        val dirPath = System.getenv("THI360_MOTION_FRAMES_DIR")
            ?: error("Missing THI360_MOTION_FRAMES_DIR")
        val dir = File(dirPath).apply { mkdirs() }
        return File(dir, "$fileName.png").absolutePath
    }

    @Test
    fun captureButtonPressFrames() {
        val p1 = framePath("01_button_01_rest")
        val p2 = framePath("01_button_02_pressed_100ms")
        val p3 = framePath("01_button_03_release_mid_180ms")
        val p4 = framePath("01_button_04_settled_600ms")

        composeRule.mainClock.autoAdvance = false
        composeRule.setContent {
            Thi360Theme(preferences = AppPreferences(locale = AppLocale.VI, themeMode = ThemeMode.LIGHT)) {
                val colors = Thi360Theme.colors
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(colors.bgPage)
                        .padding(24.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Thi360Button(
                        onClick = {},
                        shape = RoundedCornerShape(24.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.primaryFill,
                            contentColor = colors.onPrimary,
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 52.dp)
                            .testTag("capture_btn"),
                    ) {
                        Text(text = "Xem lại bài làm", style = MaterialTheme.typography.titleMedium)
                    }
                }
            }
        }

        composeRule.mainClock.advanceTimeByFrame()
        composeRule.onRoot().captureRoboImage(p1)

        // Hold press down for 100 ms (scale -> 0.97)
        composeRule.onNodeWithTag("capture_btn").performTouchInput { down(center) }
        composeRule.mainClock.advanceTimeBy(100L)
        composeRule.onRoot().captureRoboImage(p2)

        // Release and capture mid bouncy spring (~80 ms after release)
        composeRule.onNodeWithTag("capture_btn").performTouchInput { up() }
        composeRule.mainClock.advanceTimeBy(80L)
        composeRule.onRoot().captureRoboImage(p3)

        // Settled back at 1.0
        composeRule.mainClock.advanceTimeBy(520L)
        composeRule.onRoot().captureRoboImage(p4)
    }

    @Test
    fun captureExpandableSectionFrames() {
        val p1 = framePath("02_expand_01_collapsed")
        val p2 = framePath("02_expand_02_mid_140ms")
        val p3 = framePath("02_expand_03_expanded_550ms")

        var expanded by mutableStateOf(false)
        composeRule.mainClock.autoAdvance = false
        composeRule.setContent {
            Thi360Theme(preferences = AppPreferences(locale = AppLocale.VI, themeMode = ThemeMode.LIGHT)) {
                val colors = Thi360Theme.colors
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(colors.bgPage)
                        .padding(20.dp),
                ) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = colors.bgSurface,
                        border = BorderStroke(1.dp, colors.border),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Text(
                                text = "Tư duy khoa học",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = colors.text,
                            )
                            Thi360TextButton(
                                onClick = { expanded = !expanded },
                                modifier = Modifier.testTag("capture_expand_toggle"),
                            ) {
                                Text(
                                    text = if (expanded) "Thu gọn tiểu mục" else "Xem tiểu mục (2)",
                                    color = colors.primaryText,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Spacer(modifier = Modifier.size(6.dp))
                                Icon(
                                    imageVector = ResultIcons.ChevronDown,
                                    contentDescription = null,
                                    tint = colors.primaryText,
                                    modifier = Modifier
                                        .size(18.dp)
                                        .thi360ChevronRotation(expanded),
                                )
                            }
                            Thi360ExpandableSection(visible = expanded) {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = colors.bgSubtle,
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Text(
                                            text = "Logic và phân tích số liệu · 10/12 câu đúng",
                                            color = colors.text,
                                            modifier = Modifier.padding(12.dp),
                                        )
                                    }
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = colors.bgSubtle,
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Text(
                                            text = "Suy luận khoa học · 15/18 câu đúng",
                                            color = colors.text,
                                            modifier = Modifier.padding(12.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        composeRule.mainClock.advanceTimeByFrame()
        composeRule.onRoot().captureRoboImage(p1)

        composeRule.onNodeWithTag("capture_expand_toggle").performClick()
        composeRule.mainClock.advanceTimeBy(140L)
        composeRule.onRoot().captureRoboImage(p2)

        composeRule.mainClock.advanceTimeBy(450L)
        composeRule.onRoot().captureRoboImage(p3)
    }

    @Test
    fun captureSlidingSegmentedFrames() {
        val p1 = framePath("03_segmented_01_start")
        val p2 = framePath("03_segmented_02_mid_100ms")
        val p3 = framePath("03_segmented_03_end_400ms")

        var selected by mutableIntStateOf(0)
        composeRule.mainClock.autoAdvance = false
        composeRule.setContent {
            Thi360Theme(preferences = AppPreferences(locale = AppLocale.VI, themeMode = ThemeMode.LIGHT)) {
                val colors = Thi360Theme.colors
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(colors.bgPage)
                        .padding(24.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Thi360SlidingSegmentedRow(
                        selectedIndex = selected,
                        segmentCount = 2,
                        activeContainerColor = colors.primaryContainer,
                        inactiveContainerColor = colors.bgSurface,
                        activeContentColor = colors.primaryText,
                        inactiveContentColor = colors.textSecondary,
                        activeBorderColor = colors.borderStrong,
                        inactiveBorderColor = colors.border,
                        modifier = Modifier.fillMaxWidth(),
                    ) { buttonColors ->
                        SegmentedButton(
                            selected = selected == 0,
                            onClick = { selected = 0 },
                            shape = SegmentedButtonDefaults.itemShape(0, 2),
                            colors = buttonColors,
                            modifier = Modifier.heightIn(min = 48.dp),
                            label = { Text("Sáng") },
                        )
                        SegmentedButton(
                            selected = selected == 1,
                            onClick = { selected = 1 },
                            shape = SegmentedButtonDefaults.itemShape(1, 2),
                            colors = buttonColors,
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("capture_seg_dark"),
                            label = { Text("Tối") },
                        )
                    }
                }
            }
        }

        composeRule.mainClock.advanceTimeByFrame()
        composeRule.onRoot().captureRoboImage(p1)

        composeRule.onNodeWithTag("capture_seg_dark").performClick()
        composeRule.mainClock.advanceTimeBy(70L)
        composeRule.onRoot().captureRoboImage(p2)

        composeRule.mainClock.advanceTimeBy(350L)
        composeRule.onRoot().captureRoboImage(p3)
    }

    @Test
    fun captureScoreCountUpFrames() {
        val p1 = framePath("04_score_01_start_0ms")
        val p2 = framePath("04_score_02_mid_220ms")
        val p3 = framePath("04_score_03_end_650ms")

        val target = BigDecimal("87.5")
        composeRule.mainClock.autoAdvance = false
        composeRule.setContent {
            Thi360Theme(preferences = AppPreferences(locale = AppLocale.VI, themeMode = ThemeMode.LIGHT)) {
                val colors = Thi360Theme.colors
                val animated = rememberAnimatedScoreValue(targetScore = target, attemptKey = "capture-score")
                val scoreFormatted = ResultFormat.formatScore(animated, AppLocale.VI)
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(colors.bgPage)
                        .padding(24.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = colors.bgSurface,
                        border = BorderStroke(1.dp, colors.border),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(24.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(
                                text = "Tổng điểm",
                                style = MaterialTheme.typography.titleMedium,
                                color = colors.textSecondary,
                            )
                            Text(
                                text = "$scoreFormatted/100",
                                style = MaterialTheme.typography.displaySmall,
                                fontWeight = FontWeight.Bold,
                                color = colors.primaryText,
                            )
                        }
                    }
                }
            }
        }

        composeRule.mainClock.advanceTimeByFrame()
        composeRule.onRoot().captureRoboImage(p1)

        composeRule.mainClock.advanceTimeBy(220L)
        composeRule.onRoot().captureRoboImage(p2)

        composeRule.mainClock.advanceTimeBy(450L)
        composeRule.onRoot().captureRoboImage(p3)
    }

    @Test
    fun captureLoadStateCrossfadeFrames() {
        val p1 = framePath("05_crossfade_01_loading")
        val p2 = framePath("05_crossfade_02_mid_75ms")
        val p3 = framePath("05_crossfade_03_loaded_200ms")

        var state by mutableStateOf<LoadState<String>>(LoadState.Loading)
        composeRule.mainClock.autoAdvance = false
        composeRule.setContent {
            Thi360Theme(preferences = AppPreferences(locale = AppLocale.VI, themeMode = ThemeMode.LIGHT)) {
                val colors = Thi360Theme.colors
                LoadStateView(
                    state = state,
                    onRetry = {},
                    emptyContent = {},
                    modifier = Modifier.background(colors.bgPage),
                ) { text ->
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = colors.bgSurface,
                            border = BorderStroke(1.dp, colors.border),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.padding(20.dp)) {
                                Text(
                                    text = text,
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = colors.text,
                                )
                                Spacer(modifier = Modifier.height(6.dp))
                                Text(
                                    text = "Nội dung đã tải xong, chuyển tiếp hiện dần 150 ms.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = colors.textMuted,
                                )
                            }
                        }
                    }
                }
            }
        }

        composeRule.mainClock.advanceTimeByFrame()
        composeRule.onRoot().captureRoboImage(p1)

        state = LoadState.Loaded("Đề thi Đánh giá năng lực HSA")
        composeRule.mainClock.advanceTimeBy(75L)
        composeRule.onRoot().captureRoboImage(p2)

        composeRule.mainClock.advanceTimeBy(180L)
        composeRule.onRoot().captureRoboImage(p3)
    }
}
