package vn.unicom.thi360.core.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import java.math.BigDecimal
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import vn.unicom.thi360.core.theme.Thi360Theme

@RunWith(RobolectricTestRunner::class)
class MotionComponentsTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun buttonPressScaleDoesNotBlockRapidInterruptibleClicks() {
        var clicks = 0
        composeRule.setContent {
            Thi360Theme {
                Thi360Button(
                    onClick = { clicks++ },
                    modifier = Modifier.testTag("tap_btn"),
                ) {
                    Text("Tap")
                }
            }
        }

        repeat(5) {
            composeRule.onNodeWithTag("tap_btn").performClick()
        }
        composeRule.waitForIdle()
        assertEquals(5, clicks)
    }

    @Test
    fun disabledButtonDoesNotInvokeClick() {
        var clicks = 0
        composeRule.setContent {
            Thi360Theme {
                Thi360Button(
                    onClick = { clicks++ },
                    enabled = false,
                    modifier = Modifier.testTag("disabled_btn"),
                ) {
                    Text("Disabled")
                }
            }
        }

        composeRule.onNodeWithTag("disabled_btn").assertIsNotEnabled().performClick()
        assertEquals(0, clicks)
    }

    @Test
    fun expandableSectionOpensAndClosesInNormalAndReducedMotion() {
        var expandedNormal by mutableStateOf(false)
        var expandedReduced by mutableStateOf(false)
        composeRule.setContent {
            Column {
                Thi360Theme(reducedMotion = false) {
                    Column {
                        Thi360TextButton(
                            onClick = { expandedNormal = !expandedNormal },
                            modifier = Modifier.testTag("toggle_normal"),
                        ) {
                            Text("Toggle normal")
                        }
                        Thi360ExpandableSection(visible = expandedNormal) {
                            Text("Expanded Body", modifier = Modifier.testTag("body_normal"))
                        }
                    }
                }
                Thi360Theme(reducedMotion = true) {
                    Column {
                        Thi360TextButton(
                            onClick = { expandedReduced = !expandedReduced },
                            modifier = Modifier.testTag("toggle_reduced"),
                        ) {
                            Text("Toggle reduced")
                        }
                        Thi360ExpandableSection(visible = expandedReduced) {
                            Text("Expanded Reduced", modifier = Modifier.testTag("body_reduced"))
                        }
                    }
                }
            }
        }

        composeRule.onNodeWithTag("body_normal").assertDoesNotExist()
        composeRule.onNodeWithTag("toggle_normal").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("body_normal").assertIsDisplayed()
        composeRule.onNodeWithTag("toggle_normal").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("body_normal").assertDoesNotExist()

        composeRule.onNodeWithTag("body_reduced").assertDoesNotExist()
        composeRule.onNodeWithTag("toggle_reduced").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("body_reduced").assertIsDisplayed()
        composeRule.onNodeWithTag("toggle_reduced").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("body_reduced").assertDoesNotExist()
    }

    @Test
    fun scoreCountUpAnimatesAndSettlesToExactBigDecimal() {
        composeRule.mainClock.autoAdvance = false
        val target = BigDecimal("87.5")
        var observed: BigDecimal = BigDecimal.ZERO

        composeRule.setContent {
            Thi360Theme(reducedMotion = false) {
                val animated = rememberAnimatedScoreValue(targetScore = target, attemptKey = "attempt-1")
                observed = animated
                Text(
                    text = animated.toPlainString(),
                    modifier = Modifier.testTag("score"),
                )
            }
        }

        // At start (0ms), score starts at 0.
        composeRule.mainClock.advanceTimeByFrame()
        assertTrue("Expected score < target at start, was $observed", observed < target)

        // Mid-animation (~250ms), score is strictly between 0 and target.
        composeRule.mainClock.advanceTimeBy(250L)
        assertTrue("Expected score > 0 mid-animation, was $observed", observed > BigDecimal.ZERO)
        assertTrue("Expected score < target mid-animation, was $observed", observed < target)

        // After 650ms (> 600ms spec max), score reaches exact target BigDecimal.
        composeRule.mainClock.advanceTimeBy(450L)
        composeRule.waitForIdle()
        assertEquals(target, observed)
        composeRule.onNodeWithTag("score").assertTextEquals("87.5")
    }

    @Test
    fun scoreCountUpSkipsAnimationUnderReducedMotion() {
        composeRule.mainClock.autoAdvance = false
        val target = BigDecimal("92.25")

        composeRule.setContent {
            Thi360Theme(reducedMotion = true) {
                val animated = rememberAnimatedScoreValue(targetScore = target, attemptKey = "attempt-rm")
                Text(
                    text = animated.toPlainString(),
                    modifier = Modifier.testTag("score_rm"),
                )
            }
        }

        composeRule.mainClock.advanceTimeByFrame()
        composeRule.onNodeWithTag("score_rm").assertTextEquals("92.25")
    }

    @Test
    fun slidingSegmentedRowSwitchesWithoutBlockingRapidTaps() {
        var selected by mutableIntStateOf(0)
        composeRule.setContent {
            Thi360Theme {
                val colors = Thi360Theme.colors
                Thi360SlidingSegmentedRow(
                    selectedIndex = selected,
                    segmentCount = 2,
                    activeContainerColor = colors.primaryContainer,
                    inactiveContainerColor = colors.bgSurface,
                    activeContentColor = colors.primaryText,
                    inactiveContentColor = colors.textSecondary,
                    activeBorderColor = colors.borderStrong,
                    inactiveBorderColor = colors.border,
                ) { buttonColors ->
                    SegmentedButton(
                        selected = selected == 0,
                        onClick = { selected = 0 },
                        shape = SegmentedButtonDefaults.itemShape(0, 2),
                        colors = buttonColors,
                        modifier = Modifier.testTag("seg_0"),
                        label = { Text("Sáng") },
                    )
                    SegmentedButton(
                        selected = selected == 1,
                        onClick = { selected = 1 },
                        shape = SegmentedButtonDefaults.itemShape(1, 2),
                        colors = buttonColors,
                        modifier = Modifier.testTag("seg_1"),
                        label = { Text("Tối") },
                    )
                }
            }
        }

        composeRule.onNodeWithTag("seg_1").performClick()
        assertEquals(1, selected)
        composeRule.onNodeWithTag("seg_0").performClick()
        assertEquals(0, selected)
        composeRule.onNodeWithTag("seg_1").performClick()
        composeRule.waitForIdle()
        assertEquals(1, selected)
    }

    @Test
    fun animatedSnackbarHostDisplaysMessage() {
        composeRule.setContent {
            Thi360Theme {
                val hostState = remember { SnackbarHostState() }
                LaunchedEffect(Unit) {
                    hostState.showSnackbar("Đã lưu thay đổi")
                }
                Thi360AnimatedSnackbarHost(hostState = hostState)
            }
        }

        composeRule.waitForIdle()
        composeRule.onNodeWithText("Đã lưu thay đổi").assertIsDisplayed()
    }

    @Test
    fun animatedSnackbarHostAutoDismissesAfterShortDurationAndResetsOnReplace() {
        composeRule.mainClock.autoAdvance = false
        composeRule.setContent {
            Thi360Theme {
                val hostState = remember { SnackbarHostState() }
                val scope = rememberCoroutineScope()
                var job by remember { mutableStateOf<Job?>(null) }
                Column {
                    Thi360Button(
                        onClick = {
                            job?.cancel()
                            job = scope.launch {
                                hostState.showSnackbar("Không có kết nối mạng")
                            }
                        },
                        modifier = Modifier.testTag("show_snackbar_btn"),
                    ) {
                        Text("Show")
                    }
                    Thi360AnimatedSnackbarHost(hostState = hostState)
                }
            }
        }

        composeRule.onNodeWithTag("show_snackbar_btn").performClick()
        composeRule.mainClock.advanceTimeBy(700L)
        composeRule.onNodeWithTag("show_snackbar_btn").performClick()

        composeRule.mainClock.advanceTimeBy(3_500L)
        composeRule.onNodeWithText("Không có kết nối mạng").assertIsDisplayed()

        composeRule.mainClock.advanceTimeBy(1_000L)
        composeRule.onNodeWithText("Không có kết nối mạng").assertDoesNotExist()
    }

    @Test
    fun scoreCountUpSkipsWhenAlreadyAnimatedAndNotifiesOnFinish() {
        composeRule.mainClock.autoAdvance = false
        val target = BigDecimal("85.5")
        var finishedCalls = 0
        var alreadyAnimated by mutableStateOf(false)

        composeRule.setContent {
            Thi360Theme(reducedMotion = false) {
                val animated = rememberAnimatedScoreValue(
                    targetScore = target,
                    attemptKey = "attempt-once",
                    alreadyAnimated = alreadyAnimated,
                    onAnimationFinished = {
                        finishedCalls++
                        alreadyAnimated = true
                    },
                )
                Text(
                    text = animated.toPlainString(),
                    modifier = Modifier.testTag("score_once"),
                )
            }
        }

        composeRule.mainClock.advanceTimeBy(700L)
        composeRule.waitForIdle()
        assertEquals(1, finishedCalls)
        assertTrue(alreadyAnimated)
        composeRule.onNodeWithTag("score_once").assertTextEquals("85.5")
    }

    @Test
    fun popInVisibilityAnimatesInitialAppearAndHidesCleanly() {
        var visible by mutableStateOf(true)
        composeRule.setContent {
            Thi360Theme(reducedMotion = false) {
                Thi360PopInVisibility(
                    visible = visible,
                    animateOnInitialAppear = true,
                ) {
                    Text("Clear", modifier = Modifier.testTag("pop_clear"))
                }
            }
        }

        composeRule.waitForIdle()
        composeRule.onNodeWithTag("pop_clear").assertIsDisplayed()

        visible = false
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("pop_clear").assertDoesNotExist()
    }

    @Test
    fun switchTogglesCleanlyWithoutBlocking() {
        var checked by mutableStateOf(false)
        composeRule.setContent {
            Thi360Theme(reducedMotion = false) {
                Thi360Switch(
                    checked = checked,
                    onCheckedChange = { checked = it },
                    modifier = Modifier.testTag("motion_switch"),
                )
            }
        }

        composeRule.onNodeWithTag("motion_switch").performClick()
        composeRule.waitForIdle()
        assertTrue(checked)

        composeRule.onNodeWithTag("motion_switch").performClick()
        composeRule.waitForIdle()
        assertEquals(false, checked)
    }
}
