package studio.hodgepodge.snakeball;

import android.view.View;
import android.widget.FrameLayout;

import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/** Keeps the game above the visible bottom navigation bar in an edge-to-edge window. */
public final class SafeGameFrame {
    private final FrameLayout frame;
    private final int originalBottom;
    private final int[] location = new int[2];
    private WindowInsetsCompat dispatched;
    private final Runnable refresh = this::update;
    private boolean pending;

    private SafeGameFrame(FrameLayout frame) {
        this.frame = frame;
        originalBottom = frame.getPaddingBottom();
    }

    public static int bottomPadding(int original, int navBottom, int gap) {
        return Math.max(original, navBottom - Math.max(0, gap));
    }

    public static void attach(FrameLayout frame) {
        SafeGameFrame safe = new SafeGameFrame(frame);
        ViewCompat.setOnApplyWindowInsetsListener(frame, (view, insets) -> {
            safe.dispatched = insets;
            safe.scheduleRefresh();
            return insets;
        });
        frame.addOnLayoutChangeListener((v, l, t, r, b, oldL, oldT, oldR, oldB) -> safe.scheduleRefresh());
        frame.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            @Override public void onViewAttachedToWindow(View view) {
                safe.onAttached();
            }

            @Override public void onViewDetachedFromWindow(View view) {
                view.removeCallbacks(safe.refresh);
                safe.pending = false;
                safe.dispatched = null;
            }
        });
        if (frame.isAttachedToWindow()) safe.onAttached();
    }

    private void onAttached() {
        ViewCompat.requestApplyInsets(frame);
        scheduleRefresh();
    }

    // Apply padding outside the layout pass so the child can be measured again.
    private void scheduleRefresh() {
        if (pending || !frame.isAttachedToWindow()) return;
        pending = true;
        if (!frame.post(refresh)) pending = false;
    }

    private void update() {
        pending = false;
        if (!frame.isAttachedToWindow()) return;
        View decor = frame.getRootView();
        if (frame.getHeight() == 0 || decor.getHeight() == 0) return;
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(frame);
        if (insets == null) insets = dispatched;
        if (insets == null) return;

        // The parent may already have moved the frame above part or all of the bar.
        decor.getLocationInWindow(location);
        int windowBottom = location[1] + decor.getHeight();
        frame.getLocationInWindow(location);
        int gap = windowBottom - (location[1] + frame.getHeight());
        int navBottom = insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom;
        int bottom = bottomPadding(originalBottom, navBottom, gap);
        if (frame.getPaddingBottom() != bottom) {
            frame.setPadding(frame.getPaddingLeft(), frame.getPaddingTop(), frame.getPaddingRight(), bottom);
        }
    }
}
