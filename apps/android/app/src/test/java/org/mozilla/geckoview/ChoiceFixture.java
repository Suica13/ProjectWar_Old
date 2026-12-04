package org.mozilla.geckoview;

import org.mozilla.gecko.util.GeckoBundle;
import org.mozilla.geckoview.GeckoSession.PromptDelegate.ChoicePrompt;

// GeckoView deserializes DOM choices through package-private constructors.
public final class ChoiceFixture {
    private static GeckoBundle option(String id, boolean selected, boolean disabled) {
        GeckoBundle item = new GeckoBundle();
        item.putString("id", id);
        item.putString("label", id);
        item.putBoolean("selected", selected);
        item.putBoolean("disabled", disabled);
        return item;
    }

    public static ChoicePrompt make(int type) {
        GeckoBundle group = option("group", false, false);
        group.putBundleArray("items", new GeckoBundle[] {
            option("disabled", false, true), option("second", false, false)
        });
        ChoicePrompt.Choice[] choices = {
            new ChoicePrompt.Choice(option("first", true, false)),
            new ChoicePrompt.Choice(group)
        };
        return new ChoicePrompt("id", "Select", null, type, choices, null);
    }

    public static String[] selected(ChoicePrompt prompt) {
        return prompt.ensureResult().getStringArray("choices");
    }
}
