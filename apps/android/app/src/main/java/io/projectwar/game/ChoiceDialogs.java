package io.projectwar.game;

import android.app.Activity;
import android.app.AlertDialog;
import android.widget.ArrayAdapter;
import android.widget.ListView;
import java.util.ArrayList;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoSession.PromptDelegate;

final class ChoiceDialogs implements PromptDelegate {
    private final Activity activity;

    ChoiceDialogs(Activity activity) {
        this.activity = activity;
    }

    @Override
    public GeckoResult<PromptResponse> onChoicePrompt(GeckoSession session, ChoicePrompt prompt) {
        GeckoResult<PromptResponse> result = new GeckoResult<>();
        show(prompt, result);
        return result;
    }

    private static void addRows(ChoicePrompt.Choice[] choices, String indent, boolean enabled,
                                ArrayList<ChoicePrompt.Choice> rows, ArrayList<String> labels,
                                ArrayList<Boolean> selectable) {
        for (ChoicePrompt.Choice choice : choices) {
            if (choice.separator) continue;
            rows.add(choice);
            labels.add(indent + choice.label);
            selectable.add(enabled && !choice.disabled && choice.items == null);
            if (choice.items != null) {
                addRows(choice.items, indent + "    ", enabled && !choice.disabled, rows, labels, selectable);
            }
        }
    }

    private void show(ChoicePrompt prompt, GeckoResult<PromptResponse> result) {
        if (activity.isFinishing() || activity.isDestroyed()) {
            result.complete(prompt.dismiss());
            return;
        }
        ArrayList<ChoicePrompt.Choice> rows = new ArrayList<>();
        ArrayList<String> labels = new ArrayList<>();
        ArrayList<Boolean> selectable = new ArrayList<>();
        addRows(prompt.choices, "", true, rows, labels, selectable);
        boolean multiple = prompt.type == ChoicePrompt.Type.MULTIPLE;
        ListView list = new ListView(activity);
        list.setChoiceMode(multiple ? ListView.CHOICE_MODE_MULTIPLE : ListView.CHOICE_MODE_SINGLE);
        int layout = multiple ? android.R.layout.simple_list_item_multiple_choice
                              : android.R.layout.simple_list_item_single_choice;
        list.setAdapter(new ArrayAdapter<String>(activity, layout, labels) {
            @Override public boolean areAllItemsEnabled() { return false; }
            @Override public boolean isEnabled(int position) { return selectable.get(position); }
        });
        for (int i = 0; i < rows.size(); i++) {
            if (rows.get(i).selected) {
                list.setItemChecked(i, true);
                if (!multiple) list.setSelection(i);
            }
        }
        AlertDialog.Builder builder = new AlertDialog.Builder(activity)
            .setTitle(prompt.title).setView(list)
            .setNegativeButton(android.R.string.cancel, (d, w) -> result.complete(prompt.dismiss()));
        if (multiple) builder.setPositiveButton(android.R.string.ok, (d, w) -> {
            ArrayList<String> selected = new ArrayList<>();
            for (int i = 0; i < rows.size(); i++) {
                if (rows.get(i).items == null && list.isItemChecked(i)) selected.add(rows.get(i).id);
            }
            result.complete(prompt.confirm(selected.toArray(new String[0])));
        });
        AlertDialog dialog = builder.create();
        if (!multiple) list.setOnItemClickListener((parent, view, index, id) -> {
            result.complete(prompt.confirm(rows.get(index).id));
            dialog.dismiss();
        });
        dialog.setOnCancelListener(d -> result.complete(prompt.dismiss()));
        prompt.setDelegate(new PromptInstanceDelegate() {
            @Override public void onPromptDismiss(BasePrompt dismissed) { dialog.dismiss(); }
            @Override public void onPromptUpdate(BasePrompt updated) {
                dialog.dismiss();
                show((ChoicePrompt) updated, result);
            }
        });
        dialog.show();
    }
}
