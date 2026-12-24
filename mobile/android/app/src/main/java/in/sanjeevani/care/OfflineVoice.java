package in.sanjeevani.care;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.util.ArrayList;

@CapacitorPlugin(name = "OfflineVoice", permissions = {
    @Permission(alias = "mic", strings = {Manifest.permission.RECORD_AUDIO})
})
public class OfflineVoice extends Plugin {
    private SpeechRecognizer recognizer;
    private PluginCall active;

    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            requestPermissionForAlias("mic", call, "granted");
        } else granted(call);
    }

    @PermissionCallback
    private void granted(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            call.reject("Microphone permission required");
            return;
        }
        getActivity().runOnUiThread(() -> start(call, false));
    }

    @PluginMethod
    public void install(PluginCall call) {
        getActivity().runOnUiThread(() -> start(call, true));
    }

    private void start(PluginCall call, boolean install) {
        if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
            call.reject("No local recognizer");
            return;
        }
        if (active != null) {
            call.reject("Already listening");
            return;
        }
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language", "hi-IN"));
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        try {
            recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            if (install) {
                if (Build.VERSION.SDK_INT >= 33) {
                    recognizer.triggerModelDownload(intent);
                    call.resolve();
                } else call.reject("Use Android language settings");
                release();
                return;
            }
            active = call;
            recognizer.setRecognitionListener(new RecognitionListener() {
                public void onResults(Bundle data) {
                    if (active != call) return;
                    ArrayList<String> matches = data.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (matches == null || matches.isEmpty()) call.reject("No command");
                    else {
                        JSObject result = new JSObject();
                        result.put("text", matches.get(0));
                        call.resolve(result);
                    }
                    release();
                }
                public void onError(int code) {
                    if (active != call) return;
                    call.reject("Local recognition unavailable: " + code);
                    release();
                }
                public void onReadyForSpeech(Bundle data) {}
                public void onBeginningOfSpeech() {}
                public void onRmsChanged(float rms) {}
                public void onBufferReceived(byte[] audio) {}
                public void onEndOfSpeech() {}
                public void onPartialResults(Bundle data) {}
                public void onEvent(int type, Bundle data) {}
            });
            recognizer.startListening(intent);
        } catch (RuntimeException error) {
            release();
            call.reject("Check offline speech support");
        }
    }

    private void release() {
        active = null;
        if (recognizer != null) recognizer.destroy();
        recognizer = null;
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        getActivity().runOnUiThread(() -> { handleOnPause(); call.resolve(); });
    }

    @Override
    protected void handleOnPause() {
        if (active != null) active.reject("Stopped");
        release();
    }
}
