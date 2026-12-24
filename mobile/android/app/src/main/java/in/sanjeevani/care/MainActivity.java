package in.sanjeevani.care;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(OfflineVoice.class);
        super.onCreate(savedInstanceState);
    }
}
