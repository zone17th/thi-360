package vn.unicom.thi360.core.theme

import android.content.Context
import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.SpringSpec
import androidx.compose.animation.core.TweenSpec
import androidx.compose.animation.core.VisibilityThreshold
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp

/**
 * Single source of truth for Thi360 motion tokens on Android (UNI-3089 / UNI-3094).
 *
 * All springs, durations, easings, and scale factors come directly from
 * `docs/specs/2026-12-09-chuyen-dong.md` (sections 2–5). Do not scatter raw
 * animation numbers in feature screens.
 */
object Thi360Motion {
    // 2.1 Springs (shared across Web, iOS, Android)
    const val SNAPPY_DAMPING_RATIO = 0.82f
    const val SNAPPY_STIFFNESS = 439f

    const val SMOOTH_DAMPING_RATIO = 1.0f
    const val SMOOTH_STIFFNESS = 224f

    const val BOUNCY_DAMPING_RATIO = 0.62f
    const val BOUNCY_STIFFNESS = 322f

    // 2.2 Linear durations (ms)
    const val DURATION_INSTANT_MS = 100
    const val DURATION_FAST_MS = 150
    const val DURATION_BASE_MS = 200
    const val DURATION_SCORE_COUNT_MAX_MS = 600

    // 2.2 Curves
    val EaseOut: Easing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
    val EaseIn: Easing = CubicBezierEasing(0.4f, 0f, 1f, 1f)

    // 3. Component motion parameters
    const val BUTTON_PRESSED_SCALE = 0.97f
    const val ICON_BUTTON_PRESSED_SCALE = 0.92f
    const val DIALOG_ENTER_SCALE = 0.96f
    const val DIALOG_EXIT_SCALE = 0.98f
    const val CLEAR_BUTTON_HIDDEN_SCALE = 0.6f
    const val RADIO_DOT_HIDDEN_SCALE = 0.5f
    val SwitchThumbPressStretch: Dp = 4.dp

    // Navigation horizontal slide fractions (subtle spatial continuity)
    const val NAV_ENTER_SLIDE_DIVISOR = 6
    const val NAV_EXIT_SLIDE_DIVISOR = 12

    fun <T> snappy(visibilityThreshold: T? = null): SpringSpec<T> = spring(
        dampingRatio = SNAPPY_DAMPING_RATIO,
        stiffness = SNAPPY_STIFFNESS,
        visibilityThreshold = visibilityThreshold,
    )

    fun <T> smooth(visibilityThreshold: T? = null): SpringSpec<T> = spring(
        dampingRatio = SMOOTH_DAMPING_RATIO,
        stiffness = SMOOTH_STIFFNESS,
        visibilityThreshold = visibilityThreshold,
    )

    fun <T> bouncy(visibilityThreshold: T? = null): SpringSpec<T> = spring(
        dampingRatio = BOUNCY_DAMPING_RATIO,
        stiffness = BOUNCY_STIFFNESS,
        visibilityThreshold = visibilityThreshold,
    )

    fun snappyIntOffset(): SpringSpec<IntOffset> = snappy(IntOffset.VisibilityThreshold)

    fun smoothIntOffset(): SpringSpec<IntOffset> = smooth(IntOffset.VisibilityThreshold)

    fun smoothIntSize(): SpringSpec<IntSize> = smooth(IntSize.VisibilityThreshold)

    fun <T> instant(easing: Easing = EaseOut): TweenSpec<T> = tween(
        durationMillis = DURATION_INSTANT_MS,
        easing = easing,
    )

    fun <T> fast(easing: Easing = EaseOut): TweenSpec<T> = tween(
        durationMillis = DURATION_FAST_MS,
        easing = easing,
    )

    fun <T> base(easing: Easing = EaseOut): TweenSpec<T> = tween(
        durationMillis = DURATION_BASE_MS,
        easing = easing,
    )

    fun <T> exitFast(): TweenSpec<T> = tween(
        durationMillis = DURATION_FAST_MS,
        easing = EaseIn,
    )

    fun <T> exitBase(): TweenSpec<T> = tween(
        durationMillis = DURATION_BASE_MS,
        easing = EaseIn,
    )

    fun <T> scoreCountUp(): TweenSpec<T> = tween(
        durationMillis = DURATION_SCORE_COUNT_MAX_MS,
        easing = EaseOut,
    )

    fun <T> orSnap(reducedMotion: Boolean, spec: FiniteAnimationSpec<T>): FiniteAnimationSpec<T> =
        if (reducedMotion) snap() else spec

    // Navigation transitions: subtle horizontal slide + fade on smooth spring;
    // back reverses direction; reduced motion keeps fade <= 150 ms with zero translation.
    fun screenEnterTransition(reducedMotion: Boolean): EnterTransition =
        if (reducedMotion) {
            fadeIn(animationSpec = fast())
        } else {
            slideInHorizontally(animationSpec = smoothIntOffset()) { fullWidth ->
                fullWidth / NAV_ENTER_SLIDE_DIVISOR
            } + fadeIn(animationSpec = base())
        }

    fun screenExitTransition(reducedMotion: Boolean): ExitTransition =
        if (reducedMotion) {
            fadeOut(animationSpec = exitFast())
        } else {
            slideOutHorizontally(animationSpec = smoothIntOffset()) { fullWidth ->
                -fullWidth / NAV_EXIT_SLIDE_DIVISOR
            } + fadeOut(animationSpec = exitFast())
        }

    fun screenPopEnterTransition(reducedMotion: Boolean): EnterTransition =
        if (reducedMotion) {
            fadeIn(animationSpec = fast())
        } else {
            slideInHorizontally(animationSpec = smoothIntOffset()) { fullWidth ->
                -fullWidth / NAV_EXIT_SLIDE_DIVISOR
            } + fadeIn(animationSpec = fast())
        }

    fun screenPopExitTransition(reducedMotion: Boolean): ExitTransition =
        if (reducedMotion) {
            fadeOut(animationSpec = exitFast())
        } else {
            slideOutHorizontally(animationSpec = smoothIntOffset()) { fullWidth ->
                fullWidth / NAV_ENTER_SLIDE_DIVISOR
            } + fadeOut(animationSpec = exitBase())
        }

    /** Calm crossfade for top-level tab switches and entering/leaving the exam player (spec §4). */
    fun calmFadeEnter(): EnterTransition = fadeIn(animationSpec = fast())

    fun calmFadeExit(): ExitTransition = fadeOut(animationSpec = exitFast())
}

/**
 * CompositionLocal indicating whether reduced motion is active (`ANIMATOR_DURATION_SCALE == 0`
 * or test/theme override).
 */
val LocalReducedMotion = staticCompositionLocalOf { false }

/**
 * Reads Android's system reduced-motion setting (`Settings.Global.ANIMATOR_DURATION_SCALE`).
 * When set to `0f` ("Remove animations" in Accessibility / Developer options), spatial motion,
 * scaling, and spring bounces must be disabled while keeping color/opacity transitions <= 150 ms.
 */
fun readSystemReducedMotion(context: Context): Boolean = runCatching {
    Settings.Global.getFloat(
        context.contentResolver,
        Settings.Global.ANIMATOR_DURATION_SCALE,
        1f,
    ) == 0f
}.getOrDefault(false)

@Composable
internal fun rememberSystemReducedMotion(): Boolean {
    val context = LocalContext.current
    var reduced by remember(context) { mutableStateOf(readSystemReducedMotion(context)) }

    DisposableEffect(context) {
        val resolver = context.contentResolver
        val uri = runCatching {
            Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE)
        }.getOrNull()
        val observer = if (uri != null) {
            object : ContentObserver(Handler(Looper.getMainLooper())) {
                override fun onChange(selfChange: Boolean) {
                    reduced = readSystemReducedMotion(context)
                }
            }
        } else {
            null
        }
        if (uri != null && observer != null) {
            runCatching { resolver.registerContentObserver(uri, false, observer) }
        }
        onDispose {
            if (observer != null) {
                runCatching { resolver.unregisterContentObserver(observer) }
            }
        }
    }

    return reduced
}
