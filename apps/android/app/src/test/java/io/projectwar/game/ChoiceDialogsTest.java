package io.projectwar.game;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.os.Looper;
import android.view.View;
import android.widget.ListView;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.mozilla.geckoview.ChoiceFixture;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoSession.PromptDelegate.PromptResponse;
import org.mozilla.geckoview.GeckoSession.PromptDelegate.ChoicePrompt;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowAlertDialog;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28, manifest = Config.NONE)
public class ChoiceDialogsTest {
    private ChoiceDialogs host;
    private ChoicePrompt prompt;
    private AlertDialog dialog;
    private ListView list;
    private GeckoResult<PromptResponse> result;

    @Before public void setUp() {
        Activity activity = Robolectric.buildActivity(Activity.class).setup().get();
        host = new ChoiceDialogs(activity);
    }

    private void open(int type) {
        prompt = ChoiceFixture.make(type);
        result = host.onChoicePrompt(null, prompt);
        dialog = ShadowAlertDialog.getLatestAlertDialog();
        View content = dialog.findViewById(android.R.id.custom);
        list = (ListView) ((android.view.ViewGroup) content).getChildAt(0);
    }

    @Test public void singleSelectionReturnsNestedOptionId() {
        open(ChoicePrompt.Type.SINGLE);
        assertTrue(list.isItemChecked(0));
        assertFalse(list.getAdapter().isEnabled(1)); // Group heading
        assertFalse(list.getAdapter().isEnabled(2)); // Disabled option
        list.performItemClick(null, 3, 3);
        assertTrue(prompt.isComplete());
        assertArrayEquals(new String[]{"second"}, ChoiceFixture.selected(prompt));
        assertFalse(dialog.isShowing());
    }

    @Test public void multipleSelectionReturnsCheckedOptions() {
        open(ChoicePrompt.Type.MULTIPLE);
        list.setItemChecked(3, true);
        dialog.getButton(DialogInterface.BUTTON_POSITIVE).performClick();
        Shadows.shadowOf(Looper.getMainLooper()).idle();
        assertTrue(prompt.isComplete());
        assertArrayEquals(new String[]{"first", "second"}, ChoiceFixture.selected(prompt));
    }

    @Test public void updatedOptionsCompleteTheOriginalRequest() throws Throwable {
        open(ChoicePrompt.Type.SINGLE);
        AlertDialog oldDialog = dialog;
        ChoicePrompt updated = ChoiceFixture.make(ChoicePrompt.Type.MULTIPLE);
        prompt.getDelegate().onPromptUpdate(updated);
        assertFalse(oldDialog.isShowing());
        AlertDialog replacement = ShadowAlertDialog.getLatestAlertDialog();
        assertTrue(replacement.isShowing());
        replacement.getButton(DialogInterface.BUTTON_POSITIVE).performClick();
        Shadows.shadowOf(Looper.getMainLooper()).idle();
        assertTrue(updated.isComplete());
        assertArrayEquals(new String[]{"first"}, ChoiceFixture.selected(updated));
        assertNotNull(result.poll(0));
    }

    @Test public void webPageDismissesItsOpenDialog() {
        open(ChoicePrompt.Type.SINGLE);
        prompt.getDelegate().onPromptDismiss(prompt);
        assertFalse(dialog.isShowing());
    }

    @Test public void dismissCompletesPrompt() {
        open(ChoicePrompt.Type.MENU);
        dialog.cancel();
        Shadows.shadowOf(Looper.getMainLooper()).idle();
        assertTrue(prompt.isComplete());
    }
}
