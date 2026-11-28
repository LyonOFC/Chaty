package com.chaty.app;   // <-- tu applicationId

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Los plugins locales se registran ANTES de super.onCreate().
        registerPlugin(AppwritePushPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
