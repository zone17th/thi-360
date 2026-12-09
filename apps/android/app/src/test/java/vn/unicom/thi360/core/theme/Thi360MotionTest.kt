package vn.unicom.thi360.core.theme

import android.content.Context
import android.provider.Settings
import androidx.compose.animation.core.SnapSpec
import androidx.compose.animation.core.SpringSpec
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class Thi360MotionTest {

    @get:Rule
    val composeRule = createComposeRule()

    private val context: Context
        get() = ApplicationProvider.getApplicationContext()

    @After
    fun resetAnimatorDurationScale() {
        Settings.Global.putFloat(
            context.contentResolver,
            Settings.Global.ANIMATOR_DURATION_SCALE,
            1f,
        )
    }

    @Test
    fun springSpecsMatchSpecificationNumbers() {
        val snappy = Thi360Motion.snappy<Float>()
        assertEquals(0.82f, snappy.dampingRatio, 0.0001f)
        assertEquals(439f, snappy.stiffness, 0.0001f)

        val smooth = Thi360Motion.smooth<Float>()
        assertEquals(1.0f, smooth.dampingRatio, 0.0001f)
        assertEquals(224f, smooth.stiffness, 0.0001f)

        val bouncy = Thi360Motion.bouncy<Float>()
        assertEquals(0.62f, bouncy.dampingRatio, 0.0001f)
        assertEquals(322f, bouncy.stiffness, 0.0001f)
    }

    @Test
    fun linearDurationsAndScalesMatchSpecification() {
        assertEquals(100, Thi360Motion.DURATION_INSTANT_MS)
        assertEquals(150, Thi360Motion.DURATION_FAST_MS)
        assertEquals(200, Thi360Motion.DURATION_BASE_MS)
        assertEquals(600, Thi360Motion.DURATION_SCORE_COUNT_MAX_MS)

        assertEquals(0.97f, Thi360Motion.BUTTON_PRESSED_SCALE, 0.0001f)
        assertEquals(0.92f, Thi360Motion.ICON_BUTTON_PRESSED_SCALE, 0.0001f)
        assertEquals(0.96f, Thi360Motion.DIALOG_ENTER_SCALE, 0.0001f)
        assertEquals(0.6f, Thi360Motion.CLEAR_BUTTON_HIDDEN_SCALE, 0.0001f)
    }

    @Test
    fun orSnapReturnsSnapWhenReducedMotionActive() {
        val normalSpec = Thi360Motion.orSnap(false, Thi360Motion.snappy<Float>())
        val reducedSpec = Thi360Motion.orSnap(true, Thi360Motion.snappy<Float>())

        assertTrue(normalSpec is SpringSpec<Float>)
        assertTrue(reducedSpec is SnapSpec<Float>)
    }

    @Test
    fun readSystemReducedMotionReadsAnimatorDurationScale() {
        Settings.Global.putFloat(
            context.contentResolver,
            Settings.Global.ANIMATOR_DURATION_SCALE,
            1f,
        )
        assertFalse(readSystemReducedMotion(context))

        Settings.Global.putFloat(
            context.contentResolver,
            Settings.Global.ANIMATOR_DURATION_SCALE,
            0f,
        )
        assertTrue(readSystemReducedMotion(context))
    }

    @Test
    fun exitSpecsUseEaseInAndAreFasterThanEnter() {
        val exitFast = Thi360Motion.exitFast<Float>()
        val exitBase = Thi360Motion.exitBase<Float>()
        val enterBase = Thi360Motion.base<Float>()

        assertEquals(Thi360Motion.EaseIn, exitFast.easing)
        assertEquals(Thi360Motion.EaseIn, exitBase.easing)
        assertEquals(Thi360Motion.EaseOut, enterBase.easing)
        assertTrue(exitFast.durationMillis < exitBase.durationMillis)
        assertEquals(150, exitFast.durationMillis)
        assertEquals(200, exitBase.durationMillis)
    }

    @Test
    fun themePropagatesSystemReducedMotionAndExplicitOverride() {
        Settings.Global.putFloat(
            context.contentResolver,
            Settings.Global.ANIMATOR_DURATION_SCALE,
            0f,
        )

        composeRule.setContent {
            Column {
                Thi360Theme {
                    Text(
                        text = Thi360Theme.reducedMotion.toString(),
                        modifier = Modifier.testTag("reduced_flag"),
                    )
                }
                Thi360Theme(reducedMotion = false) {
                    Text(
                        text = Thi360Theme.reducedMotion.toString(),
                        modifier = Modifier.testTag("override_flag"),
                    )
                }
            }
        }
        composeRule.onNodeWithTag("reduced_flag").assertTextEquals("true")
        composeRule.onNodeWithTag("override_flag").assertTextEquals("false")
    }
}
