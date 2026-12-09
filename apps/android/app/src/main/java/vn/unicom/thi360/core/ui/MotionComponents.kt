package vn.unicom.thi360.core.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.lazy.LazyItemScope
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonColors
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ButtonElevation
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonColors
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SegmentedButtonColors
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.SingleChoiceSegmentedButtonRowScope
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarData
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchColors
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.AccessibilityManager
import androidx.compose.ui.platform.LocalAccessibilityManager
import java.math.BigDecimal
import java.math.RoundingMode
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import vn.unicom.thi360.core.theme.Thi360Motion
import vn.unicom.thi360.core.theme.Thi360Theme

/**
 * Press-down feedback per spec §3: scales down in 100 ms ease-out while pressed
 * and springs back to 1.0 on release with `bouncy`. Disabled buttons and reduced
 * motion stay at scale 1.0. Zero layout change at rest.
 */
@Composable
fun Modifier.thi360PressScale(
    interactionSource: InteractionSource,
    enabled: Boolean = true,
    pressedScale: Float = Thi360Motion.BUTTON_PRESSED_SCALE,
): Modifier {
    val reducedMotion = Thi360Theme.reducedMotion
    val isPressed by interactionSource.collectIsPressedAsState()
    val targetScale = if (isPressed && enabled && !reducedMotion) pressedScale else 1f
    val scaleState = animateFloatAsState(
        targetValue = targetScale,
        animationSpec = when {
            reducedMotion || !enabled -> snap()
            isPressed -> Thi360Motion.instant()
            else -> Thi360Motion.bouncy()
        },
        label = "thi360_press_scale",
    )
    return this.graphicsLayer {
        val s = scaleState.value
        scaleX = s
        scaleY = s
    }
}

@Composable
fun Thi360Button(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    shape: Shape = ButtonDefaults.shape,
    colors: ButtonColors = ButtonDefaults.buttonColors(),
    elevation: ButtonElevation? = ButtonDefaults.buttonElevation(),
    border: BorderStroke? = null,
    contentPadding: PaddingValues = ButtonDefaults.ContentPadding,
    interactionSource: MutableInteractionSource? = null,
    content: @Composable RowScope.() -> Unit,
) {
    val effectiveInteractionSource = interactionSource ?: remember { MutableInteractionSource() }
    Button(
        onClick = onClick,
        modifier = modifier.thi360PressScale(
            interactionSource = effectiveInteractionSource,
            enabled = enabled,
            pressedScale = Thi360Motion.BUTTON_PRESSED_SCALE,
        ),
        enabled = enabled,
        shape = shape,
        colors = colors,
        elevation = elevation,
        border = border,
        contentPadding = contentPadding,
        interactionSource = effectiveInteractionSource,
        content = content,
    )
}

@Composable
fun Thi360OutlinedButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    shape: Shape = ButtonDefaults.outlinedShape,
    colors: ButtonColors = ButtonDefaults.outlinedButtonColors(),
    elevation: ButtonElevation? = null,
    border: BorderStroke? = ButtonDefaults.outlinedButtonBorder(enabled),
    contentPadding: PaddingValues = ButtonDefaults.ContentPadding,
    interactionSource: MutableInteractionSource? = null,
    content: @Composable RowScope.() -> Unit,
) {
    val effectiveInteractionSource = interactionSource ?: remember { MutableInteractionSource() }
    OutlinedButton(
        onClick = onClick,
        modifier = modifier.thi360PressScale(
            interactionSource = effectiveInteractionSource,
            enabled = enabled,
            pressedScale = Thi360Motion.BUTTON_PRESSED_SCALE,
        ),
        enabled = enabled,
        shape = shape,
        colors = colors,
        elevation = elevation,
        border = border,
        contentPadding = contentPadding,
        interactionSource = effectiveInteractionSource,
        content = content,
    )
}

@Composable
fun Thi360TextButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    shape: Shape = ButtonDefaults.textShape,
    colors: ButtonColors = ButtonDefaults.textButtonColors(),
    elevation: ButtonElevation? = null,
    border: BorderStroke? = null,
    contentPadding: PaddingValues = ButtonDefaults.TextButtonContentPadding,
    interactionSource: MutableInteractionSource? = null,
    content: @Composable RowScope.() -> Unit,
) {
    val effectiveInteractionSource = interactionSource ?: remember { MutableInteractionSource() }
    TextButton(
        onClick = onClick,
        modifier = modifier.thi360PressScale(
            interactionSource = effectiveInteractionSource,
            enabled = enabled,
            pressedScale = Thi360Motion.BUTTON_PRESSED_SCALE,
        ),
        enabled = enabled,
        shape = shape,
        colors = colors,
        elevation = elevation,
        border = border,
        contentPadding = contentPadding,
        interactionSource = effectiveInteractionSource,
        content = content,
    )
}

@Composable
fun Thi360FilledTonalButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    shape: Shape = ButtonDefaults.filledTonalShape,
    colors: ButtonColors = ButtonDefaults.filledTonalButtonColors(),
    elevation: ButtonElevation? = ButtonDefaults.filledTonalButtonElevation(),
    border: BorderStroke? = null,
    contentPadding: PaddingValues = ButtonDefaults.ContentPadding,
    interactionSource: MutableInteractionSource? = null,
    content: @Composable RowScope.() -> Unit,
) {
    val effectiveInteractionSource = interactionSource ?: remember { MutableInteractionSource() }
    FilledTonalButton(
        onClick = onClick,
        modifier = modifier.thi360PressScale(
            interactionSource = effectiveInteractionSource,
            enabled = enabled,
            pressedScale = Thi360Motion.BUTTON_PRESSED_SCALE,
        ),
        enabled = enabled,
        shape = shape,
        colors = colors,
        elevation = elevation,
        border = border,
        contentPadding = contentPadding,
        interactionSource = effectiveInteractionSource,
        content = content,
    )
}

@Composable
fun Thi360IconButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    colors: IconButtonColors = IconButtonDefaults.iconButtonColors(),
    interactionSource: MutableInteractionSource? = null,
    content: @Composable () -> Unit,
) {
    val effectiveInteractionSource = interactionSource ?: remember { MutableInteractionSource() }
    IconButton(
        onClick = onClick,
        modifier = modifier.thi360PressScale(
            interactionSource = effectiveInteractionSource,
            enabled = enabled,
            pressedScale = Thi360Motion.ICON_BUTTON_PRESSED_SCALE,
        ),
        enabled = enabled,
        colors = colors,
        interactionSource = effectiveInteractionSource,
        content = content,
    )
}

/**
 * Expandable section per spec §3: animates height with `smooth` spring and fades content,
 * collapsing faster with `exitBase` + `exitFast`. In reduced motion, fades only without vertical slide.
 */
@Composable
fun Thi360ExpandableSection(
    visible: Boolean,
    modifier: Modifier = Modifier,
    label: String = "thi360_expandable",
    content: @Composable () -> Unit,
) {
    val reducedMotion = Thi360Theme.reducedMotion
    AnimatedVisibility(
        visible = visible,
        modifier = modifier,
        enter = if (reducedMotion) {
            fadeIn(animationSpec = Thi360Motion.fast())
        } else {
            expandVertically(
                animationSpec = Thi360Motion.smoothIntSize(),
                expandFrom = Alignment.Top,
            ) + fadeIn(animationSpec = Thi360Motion.fast())
        },
        exit = if (reducedMotion) {
            fadeOut(animationSpec = Thi360Motion.exitFast())
        } else {
            shrinkVertically(
                animationSpec = Thi360Motion.exitBase(),
                shrinkTowards = Alignment.Top,
            ) + fadeOut(animationSpec = Thi360Motion.exitFast())
        },
        label = label,
    ) {
        content()
    }
}

/**
 * Smooth container height animation (`smooth` spring, or `fast` when `calm = true` in the exam player;
 * snaps immediately under reduced motion).
 */
@Composable
fun Modifier.thi360AnimateContentSize(calm: Boolean = false): Modifier {
    val reducedMotion = Thi360Theme.reducedMotion
    val spec = when {
        reducedMotion -> snap()
        calm -> Thi360Motion.fast()
        else -> Thi360Motion.smoothIntSize()
    }
    return this.animateContentSize(animationSpec = spec)
}

/**
 * Rotates a chevron icon 0° ↔ 180° in sync with expand/collapse (`smooth` for accordions,
 * `snappy` for dropdown menus; snaps in reduced motion).
 */
@Composable
fun Modifier.thi360ChevronRotation(
    expanded: Boolean,
    snappy: Boolean = false,
): Modifier {
    val reducedMotion = Thi360Theme.reducedMotion
    val angleState = animateFloatAsState(
        targetValue = if (expanded) 180f else 0f,
        animationSpec = when {
            reducedMotion -> snap()
            snappy -> Thi360Motion.snappy()
            else -> Thi360Motion.smooth()
        },
        label = "thi360_chevron_rotation",
    )
    return this.graphicsLayer {
        rotationZ = angleState.value
    }
}

/**
 * Standard LazyColumn/LazyRow item animation per spec §3: fade 150 ms in/out and
 * placement shift on `smooth` spring (placement disabled under reduced motion).
 */
@Composable
fun LazyItemScope.thi360AnimateItem(modifier: Modifier = Modifier): Modifier {
    val reducedMotion = Thi360Theme.reducedMotion
    return modifier.animateItem(
        fadeInSpec = Thi360Motion.fast(),
        placementSpec = if (reducedMotion) null else Thi360Motion.smoothIntOffset(),
        fadeOutSpec = Thi360Motion.exitFast(),
    )
}

/**
 * Search clear button pop-in per spec §3: scales 0.6 → 1 with `snappy` + fade in;
 * shrinks 1 → 0.6 with `exitFast` + fade out. Fade-only in reduced motion.
 */
@Composable
fun Thi360PopInVisibility(
    visible: Boolean,
    modifier: Modifier = Modifier,
    animateOnInitialAppear: Boolean = false,
    label: String = "thi360_pop_in",
    content: @Composable () -> Unit,
) {
    val reducedMotion = Thi360Theme.reducedMotion
    val visibleState = remember {
        MutableTransitionState(if (animateOnInitialAppear) false else visible)
    }
    visibleState.targetState = visible
    AnimatedVisibility(
        visibleState = visibleState,
        modifier = modifier,
        enter = if (reducedMotion) {
            fadeIn(animationSpec = Thi360Motion.fast())
        } else {
            scaleIn(
                animationSpec = Thi360Motion.snappy(),
                initialScale = Thi360Motion.CLEAR_BUTTON_HIDDEN_SCALE,
            ) + fadeIn(animationSpec = Thi360Motion.fast())
        },
        exit = if (reducedMotion) {
            fadeOut(animationSpec = Thi360Motion.exitFast())
        } else {
            scaleOut(
                animationSpec = Thi360Motion.exitFast(),
                targetScale = Thi360Motion.CLEAR_BUTTON_HIDDEN_SCALE,
            ) + fadeOut(animationSpec = Thi360Motion.exitFast())
        },
        label = label,
    ) {
        content()
    }
}

/**
 * Modifier form of dialog surface entrance per spec §3: scales 0.96 → 1 on `smooth` spring +
 * fades in 200 ms. Apply directly to `AlertDialog(modifier = ...)` or a `Dialog`'s root `Surface`
 * so the animation runs inside the dialog window. Under reduced motion, fades in 150 ms at scale 1.0.
 */
@Composable
fun Modifier.thi360DialogEnter(): Modifier {
    val reducedMotion = Thi360Theme.reducedMotion
    val scale = remember { Animatable(if (reducedMotion) 1f else Thi360Motion.DIALOG_ENTER_SCALE) }
    val alpha = remember { Animatable(0f) }

    LaunchedEffect(reducedMotion) {
        if (reducedMotion) {
            scale.snapTo(1f)
            alpha.animateTo(1f, animationSpec = Thi360Motion.fast())
        } else {
            launch { scale.animateTo(1f, animationSpec = Thi360Motion.smooth()) }
            launch { alpha.animateTo(1f, animationSpec = Thi360Motion.base()) }
        }
    }

    return this.graphicsLayer {
        scaleX = scale.value
        scaleY = scale.value
        this.alpha = alpha.value
        transformOrigin = TransformOrigin.Center
    }
}

/**
 * Snackbar host per spec §3: slides in from bottom on `snappy` spring and exits faster
 * with `exitFast` (150 ms ease-in). Under reduced motion, fades only without vertical slide.
 * Preserves Material3 `SnackbarHost` auto-dismiss semantics (duration + accessibility timeout).
 */
@Composable
fun Thi360AnimatedSnackbarHost(
    hostState: SnackbarHostState,
    modifier: Modifier = Modifier,
    snackbar: @Composable (SnackbarData) -> Unit = { Snackbar(snackbarData = it) },
) {
    val currentSnackbarData = hostState.currentSnackbarData
    val accessibilityManager = LocalAccessibilityManager.current
    LaunchedEffect(currentSnackbarData) {
        if (currentSnackbarData != null) {
            val durationMillis = currentSnackbarData.visuals.duration.toMillis(
                hasAction = currentSnackbarData.visuals.actionLabel != null,
                accessibilityManager = accessibilityManager,
            )
            if (durationMillis != Long.MAX_VALUE) {
                delay(durationMillis)
                currentSnackbarData.dismiss()
            }
        }
    }

    val reducedMotion = Thi360Theme.reducedMotion
    AnimatedContent(
        targetState = currentSnackbarData,
        modifier = modifier,
        transitionSpec = {
            val enter = when {
                targetState == null -> EnterTransition.None
                reducedMotion -> fadeIn(animationSpec = Thi360Motion.fast())
                else -> slideInVertically(animationSpec = Thi360Motion.snappyIntOffset()) { it / 2 } +
                    fadeIn(animationSpec = Thi360Motion.fast())
            }
            val exit = when {
                initialState == null -> ExitTransition.None
                reducedMotion -> fadeOut(animationSpec = Thi360Motion.exitFast())
                else -> slideOutVertically(animationSpec = Thi360Motion.exitFast()) { it / 2 } +
                    fadeOut(animationSpec = Thi360Motion.exitFast())
            }
            enter togetherWith exit
        },
        label = "thi360_snackbar_host",
    ) { data ->
        if (data != null) {
            snackbar(data)
        }
    }
}

private fun SnackbarDuration.toMillis(
    hasAction: Boolean,
    accessibilityManager: AccessibilityManager?,
): Long {
    val original = when (this) {
        SnackbarDuration.Indefinite -> Long.MAX_VALUE
        SnackbarDuration.Long -> 10_000L
        SnackbarDuration.Short -> 4_000L
    }
    if (accessibilityManager == null) {
        return original
    }
    return accessibilityManager.calculateRecommendedTimeoutMillis(
        original,
        containsIcons = true,
        containsText = true,
        containsControls = hasAction,
    )
}

/**
 * Switch wrapper per spec §3: animates track and border colors over 150 ms (`fast`) while
 * preserving Material3 Switch's native thumb slide and press-widening without distorting the
 * outer track. Zero geometry drift at rest.
 */
@Composable
fun Thi360Switch(
    checked: Boolean,
    onCheckedChange: ((Boolean) -> Unit)?,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    colors: SwitchColors = SwitchDefaults.colors(),
    interactionSource: MutableInteractionSource? = null,
) {
    val animatedTrackColor by animateColorAsState(
        targetValue = if (checked) colors.checkedTrackColor else colors.uncheckedTrackColor,
        animationSpec = Thi360Motion.fast(),
        label = "thi360_switch_track",
    )
    val animatedBorderColor by animateColorAsState(
        targetValue = if (checked) colors.checkedBorderColor else colors.uncheckedBorderColor,
        animationSpec = Thi360Motion.fast(),
        label = "thi360_switch_border",
    )
    val effectiveColors = colors.copy(
        checkedTrackColor = animatedTrackColor,
        uncheckedTrackColor = animatedTrackColor,
        checkedBorderColor = animatedBorderColor,
        uncheckedBorderColor = animatedBorderColor,
    )

    Switch(
        checked = checked,
        onCheckedChange = onCheckedChange,
        modifier = modifier,
        enabled = enabled,
        colors = effectiveColors,
        interactionSource = interactionSource,
    )
}

/**
 * Sliding segmented row per spec §3: drives a sliding active indicator across segments with
 * `snappy` spring clipped to the outer capsule boundary (matching M3 resting geometry seamlessly
 * with zero end-of-slide shape pop or overshoot flicker). Snaps immediately under reduced motion.
 */
@Composable
fun Thi360SlidingSegmentedRow(
    selectedIndex: Int,
    segmentCount: Int,
    activeContainerColor: Color,
    inactiveContainerColor: Color,
    activeContentColor: Color,
    inactiveContentColor: Color,
    activeBorderColor: Color,
    inactiveBorderColor: Color,
    modifier: Modifier = Modifier,
    content: @Composable SingleChoiceSegmentedButtonRowScope.(colors: SegmentedButtonColors) -> Unit,
) {
    val reducedMotion = Thi360Theme.reducedMotion
    val animatedIndex = remember { Animatable(selectedIndex.toFloat()) }
    LaunchedEffect(selectedIndex, reducedMotion) {
        val target = selectedIndex.toFloat()
        if (reducedMotion) {
            animatedIndex.snapTo(target)
        } else if (animatedIndex.value != target) {
            animatedIndex.animateTo(
                targetValue = target,
                animationSpec = Thi360Motion.snappy(),
            )
        }
    }
    val isSliding = !reducedMotion && segmentCount > 1 && animatedIndex.isRunning
    val effectiveColors = SegmentedButtonDefaults.colors(
        activeContainerColor = if (isSliding) Color.Transparent else activeContainerColor,
        activeContentColor = activeContentColor,
        activeBorderColor = activeBorderColor,
        inactiveContainerColor = if (isSliding) Color.Transparent else inactiveContainerColor,
        inactiveContentColor = inactiveContentColor,
        inactiveBorderColor = inactiveBorderColor,
    )
    val clipPath = remember { Path() }

    SingleChoiceSegmentedButtonRow(
        modifier = modifier.drawBehind {
            if (isSliding && segmentCount > 0) {
                val radius = size.height / 2f
                clipPath.reset()
                clipPath.addRoundRect(
                    RoundRect(
                        left = 0f,
                        top = 0f,
                        right = size.width,
                        bottom = size.height,
                        cornerRadius = CornerRadius(radius, radius),
                    ),
                )
                clipPath(clipPath) {
                    drawRect(color = inactiveContainerColor)
                    val segWidth = size.width / segmentCount
                    val clampedIndex = animatedIndex.value.coerceIn(0f, (segmentCount - 1).toFloat())
                    drawRect(
                        color = activeContainerColor,
                        topLeft = Offset(clampedIndex * segWidth, 0f),
                        size = Size(segWidth, size.height),
                    )
                }
            }
        },
    ) {
        content(effectiveColors)
    }
}

/**
 * Animated progress bar fraction per spec §3 (`smooth` spring; `fast` when `calm = true`;
 * snaps immediately under reduced motion).
 */
@Composable
fun rememberAnimatedProgress(
    targetFraction: Float,
    calm: Boolean = false,
): Float {
    val reducedMotion = Thi360Theme.reducedMotion
    val clamped = targetFraction.coerceIn(0f, 1f)
    val animated by animateFloatAsState(
        targetValue = clamped,
        animationSpec = when {
            reducedMotion -> snap()
            calm -> Thi360Motion.fast()
            else -> Thi360Motion.smooth()
        },
        label = "thi360_progress",
    )
    return animated
}

/**
 * One-shot score count-up animation for the Result screen per spec §3:
 * counts up once on screen open over max 600 ms (`EaseOut`), then returns the exact
 * [targetScore] BigDecimal. Immediately returns [targetScore] under reduced motion.
 */
@Composable
fun rememberAnimatedScoreValue(
    targetScore: BigDecimal,
    attemptKey: Any,
    alreadyAnimated: Boolean = false,
    onAnimationFinished: () -> Unit = {},
): BigDecimal {
    val reducedMotion = Thi360Theme.reducedMotion
    if (reducedMotion || alreadyAnimated || targetScore <= BigDecimal.ZERO) {
        return targetScore
    }
    val progress = remember(attemptKey, targetScore) { Animatable(0f) }
    LaunchedEffect(attemptKey, targetScore) {
        progress.snapTo(0f)
        progress.animateTo(
            targetValue = 1f,
            animationSpec = Thi360Motion.scoreCountUp(),
        )
        onAnimationFinished()
    }
    val fraction = progress.value
    if (fraction >= 0.999f) {
        return targetScore
    }
    val displayScale = targetScore.stripTrailingZeros().scale().coerceIn(0, 2)
    return targetScore
        .multiply(BigDecimal.valueOf(fraction.toDouble()))
        .setScale(displayScale, RoundingMode.HALF_UP)
}

/** Non-snapshot holder for caching the previous phase's payload during a crossfade exit without mutating MutableState in composition. */
internal class MotionValueRef<T>(var value: T)
