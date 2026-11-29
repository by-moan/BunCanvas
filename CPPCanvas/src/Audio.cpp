class AudioObject;

struct AudioVoice {
    ma_decoder decoder{};
    bool decoderInitialized = false;
    const AudioObject* owner = nullptr;

    std::atomic<bool> playing{false};
    std::atomic<bool> ended{false};
    std::atomic<bool> loop{false};
    std::atomic<float> volume{1.0f};
    std::atomic<bool> muted{false};
    std::atomic<float> playbackRate{1.0f};

    ma_uint64 totalFrames = 0;
    std::atomic<ma_uint64> currentFrame{0};
    ma_uint32 sampleRate = 44100;
    ma_uint32 channels = 2;

    std::mutex decoderMutex;

    ~AudioVoice() {
        if (decoderInitialized) {
            ma_decoder_uninit(&decoder);
        }
    }
};

class AudioBackend {
    bool valid = false;
    bool hasInit = false;
    bool started = false;
    std::vector<float> scratchBuffer;

public:
    ma_device device{};
    std::vector<std::shared_ptr<AudioVoice>> voices;
    std::mutex voiceMutex;

    AudioBackend() = default;

    bool isValid() const {
        return valid;
    }

    void init() {
        if (hasInit) return;
        hasInit = true;

        ma_device_config config = ma_device_config_init(ma_device_type_playback);
        config.playback.format   = ma_format_f32;
        config.playback.channels = 2;
        config.sampleRate        = 44100;
        config.dataCallback      = AudioBackend::dataCallback;
        config.pUserData         = this;

        if (ma_device_init(nullptr, &config, &device) == MA_SUCCESS) {
            valid = true;
        } else {
            std::cerr << "[CRIT_ERR] ma_device_init failed\n";
        }
    }

    ~AudioBackend() {
        if (valid) {
            ma_device_uninit(&device);
        }
    }

    void start() {
        if (!valid || started) return;
        ma_result result = ma_device_start(&device);
        if (result != MA_SUCCESS) {
            std::cerr << "[CRIT_ERR] ma_device_start failed: " << result << '\n';
            return;
        }
        started = true;
    }

    void registerVoice(const std::shared_ptr<AudioVoice>& voice) {
        std::lock_guard<std::mutex> lock(voiceMutex);
        voices.push_back(voice);
    }

    void unregisterVoice(const std::shared_ptr<AudioVoice>& voice) {
        if (!voice) return;
        std::lock_guard<std::mutex> lock(voiceMutex);
        voices.erase(
            std::remove(voices.begin(), voices.end(), voice),
            voices.end()
        );
    }

    static void dataCallback(
        ma_device* pDevice,
        void* pOutput,
        const void* /*pInput*/,
        ma_uint32 frameCount
    ) {
        auto* backend = static_cast<AudioBackend*>(pDevice->pUserData);
        auto* out = static_cast<float*>(pOutput);
        const ma_uint32 channels = pDevice->playback.channels;
        const size_t totalSamples = static_cast<size_t>(frameCount) * channels;

        std::fill(out, out + totalSamples, 0.0f);

        std::lock_guard<std::mutex> lock(backend->voiceMutex);

        if (backend->scratchBuffer.size() < totalSamples) {
            backend->scratchBuffer.resize(totalSamples);
        }

        for (auto& voice : backend->voices) {
            if (!voice->playing.load(std::memory_order_acquire)) {
                continue;
            }

            std::unique_lock<std::mutex> decLock(voice->decoderMutex, std::try_to_lock);
            if (!decLock.owns_lock() || !voice->decoderInitialized) {
                continue;
            }

            ma_uint64 framesRemaining = frameCount;
            ma_uint64 outOffsetFrames = 0;

            while (framesRemaining > 0) {
                ma_uint64 framesRead = 0;
                ma_result res = ma_decoder_read_pcm_frames(
                    &voice->decoder,
                    backend->scratchBuffer.data() + (outOffsetFrames * channels),
                    framesRemaining,
                    &framesRead
                );

                outOffsetFrames += framesRead;
                framesRemaining -= framesRead;

                if (framesRead == 0 || res == MA_AT_END) {
                    if (voice->loop.load(std::memory_order_relaxed)) {
                        ma_decoder_seek_to_pcm_frame(&voice->decoder, 0);
                        voice->currentFrame.store(0, std::memory_order_relaxed);
                        // Avoid infinite loop on empty/corrupt files
                        if (framesRead == 0 && voice->totalFrames == 0) {
                            voice->playing.store(false, std::memory_order_release);
                            voice->ended.store(true, std::memory_order_release);
                            break;
                        }
                    } else {
                        voice->playing.store(false, std::memory_order_release);
                        voice->ended.store(true, std::memory_order_release);
                        break;
                    }
                } else if (res != MA_SUCCESS) {
                    voice->playing.store(false, std::memory_order_release);
                    break;
                }
            }

            ma_uint64 cursor = 0;
            if (ma_decoder_get_cursor_in_pcm_frames(&voice->decoder, &cursor) == MA_SUCCESS) {
                voice->currentFrame.store(cursor, std::memory_order_relaxed);
            }

            const float gain = voice->muted.load(std::memory_order_relaxed)
                ? 0.0f
                : voice->volume.load(std::memory_order_relaxed);

            if (gain > 0.0f && outOffsetFrames > 0) {
                const ma_uint64 samplesToMix = outOffsetFrames * channels;
                for (ma_uint64 i = 0; i < samplesToMix; ++i) {
                    out[i] += backend->scratchBuffer[i] * gain;
                }
            }
        }
    }
};

class AudioObject {
    AudioBackend& backend;
    std::string path;
    std::shared_ptr<AudioVoice> voice;

    float volume = 1.0f;
    float playbackRate = 1.0f;
    bool muted = false;
    bool loop = false;
    bool hasError = false;
    uint16_t readyState = 0; // HAVE_NOTHING = 0, HAVE_METADATA = 1, HAVE_ENOUGH_DATA = 4

    void unloadVoice() {
        if (voice) {
            voice->playing.store(false, std::memory_order_release);
            backend.unregisterVoice(voice);
            voice.reset();
        }
        readyState = 0;
        hasError = false;
    }

public:
    static constexpr uint64_t MAGIC = 0x15EBD88E;
    uint64_t magic = MAGIC;

    explicit AudioObject(AudioBackend& backend) : backend(backend) {}

    AudioObject(AudioBackend& backend, const std::string& filePath)
        : backend(backend) {
        setSource(filePath);
    }

    ~AudioObject() {
        magic = 0;
        unloadVoice();
    }

    bool load() {
        unloadVoice();
        if (path.empty() || !backend.isValid()) {
            return false;
        }

        auto newVoice = std::make_shared<AudioVoice>();
        newVoice->owner = this;
        newVoice->volume.store(volume, std::memory_order_relaxed);
        newVoice->muted.store(muted, std::memory_order_relaxed);
        newVoice->loop.store(loop, std::memory_order_relaxed);
        newVoice->playbackRate.store(playbackRate, std::memory_order_relaxed);

        ma_decoder_config decoderConfig = ma_decoder_config_init(ma_format_f32, 2, 44100);
        if (ma_decoder_init_file(path.c_str(), &decoderConfig, &newVoice->decoder) != MA_SUCCESS) {
            hasError = true;
            readyState = 0;
            return false;
        }

        newVoice->decoderInitialized = true;
        newVoice->sampleRate = 44100;
        newVoice->channels = 2;

        ma_uint64 length = 0;
        if (ma_decoder_get_length_in_pcm_frames(&newVoice->decoder, &length) == MA_SUCCESS) {
            newVoice->totalFrames = length;
        }

        voice = newVoice;
        readyState = 4; // HAVE_ENOUGH_DATA
        backend.registerVoice(voice);
        return true;
    }

    void setSource(const std::string& newPath) {
        path = newPath;
        if (!path.empty()) {
            load();
        } else {
            unloadVoice();
        }
    }

    const std::string& getSource() const {
        return path;
    }

    bool play() {
        if (!backend.isValid()) return false;
        if (!voice && !path.empty()) {
            if (!load()) return false;
        }
        if (!voice) return false;

        // HTMLMediaElement' spec: calling play() when ended restarts from 0
        if (voice->ended.load(std::memory_order_acquire)) {
            setCurrentTime(0.0);
            voice->ended.store(false, std::memory_order_release);
        }

        voice->playing.store(true, std::memory_order_release);
        return true;
    }

    void pause() {
        if (voice) {
            voice->playing.store(false, std::memory_order_release);
        }
    }

    void stop() {
        if (voice) {
            voice->playing.store(false, std::memory_order_release);
            setCurrentTime(0.0);
            voice->ended.store(false, std::memory_order_release);
        }
    }

    double getCurrentTime() const {
        if (!voice || voice->sampleRate == 0) return 0.0;
        return static_cast<double>(voice->currentFrame.load(std::memory_order_relaxed)) /
               static_cast<double>(voice->sampleRate);
    }

    void setCurrentTime(double seconds) {
        if (!voice || voice->sampleRate == 0) return;
        double clamped = std::max(0.0, seconds);
        double dur = getDuration();
        if (!std::isnan(dur) && clamped > dur) {
            clamped = dur;
        }

        ma_uint64 targetFrame = static_cast<ma_uint64>(clamped * voice->sampleRate);
        {
            std::lock_guard<std::mutex> lock(voice->decoderMutex);
            if (voice->decoderInitialized) {
                ma_decoder_seek_to_pcm_frame(&voice->decoder, targetFrame);
            }
        }
        voice->currentFrame.store(targetFrame, std::memory_order_relaxed);
        if (targetFrame < voice->totalFrames) {
            voice->ended.store(false, std::memory_order_release);
        }
    }

    double getDuration() const {
        if (!voice || voice->totalFrames == 0 || voice->sampleRate == 0) {
            return std::nan("");
        }
        return static_cast<double>(voice->totalFrames) / static_cast<double>(voice->sampleRate);
    }

    float getVolume() const { return volume; }
    void setVolume(float v) {
        volume = std::clamp(v, 0.0f, 1.0f);
        if (voice) voice->volume.store(volume, std::memory_order_relaxed);
    }

    bool getMuted() const { return muted; }
    void setMuted(bool m) {
        muted = m;
        if (voice) voice->muted.store(muted, std::memory_order_relaxed);
    }

    bool getLoop() const { return loop; }
    void setLoop(bool l) {
        loop = l;
        if (voice) voice->loop.store(loop, std::memory_order_relaxed);
    }

    float getPlaybackRate() const { return playbackRate; }
    void setPlaybackRate(float r) {
        playbackRate = r;
        if (voice) voice->playbackRate.store(playbackRate, std::memory_order_relaxed);
    }

    bool isPaused() const {
        return !voice || !voice->playing.load(std::memory_order_acquire);
    }

    bool isEnded() const {
        return voice && voice->ended.load(std::memory_order_acquire);
    }

    uint16_t getReadyState() const { return readyState; }
    bool getHasError() const { return hasError; }
};

static AudioBackend globalAudioBackend;

extern "C" {
    WINDOWS_EXPORT void audio_backend_init() {
        globalAudioBackend.init();
        globalAudioBackend.start();
    }

    WINDOWS_EXPORT AudioObject* audio_create(const char* path) {
        if (path && path[0] != '\0') {
            return new AudioObject(globalAudioBackend, path);
        }
        return new AudioObject(globalAudioBackend);
    }

    WINDOWS_EXPORT void audio_destroy(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        delete obj;
    }

    WINDOWS_EXPORT bool audio_load(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->load() : false;
    }

    WINDOWS_EXPORT bool audio_play(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->play() : false;
    }

    WINDOWS_EXPORT void audio_pause(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        if (obj) obj->pause();
    }

    WINDOWS_EXPORT void audio_stop(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        if (obj) obj->stop();
    }

    WINDOWS_EXPORT void audio_set_src(void* ptr, const char* path) {
        auto* obj = validated<AudioObject>(ptr);
        if (obj) obj->setSource(path ? path : "");
    }

    WINDOWS_EXPORT const char* audio_get_src(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->getSource().c_str() : "";
    }

    WINDOWS_EXPORT double audio_get_current_time(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->getCurrentTime() : 0.0;
    }

    WINDOWS_EXPORT void audio_set_current_time(void* ptr, double seconds) {
        auto* obj = validated<AudioObject>(ptr);
        if (obj) obj->setCurrentTime(seconds);
    }

    WINDOWS_EXPORT double audio_get_duration(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->getDuration() : std::nan("");
    }

    WINDOWS_EXPORT float audio_get_volume(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->getVolume() : 1.0f;
    }

    WINDOWS_EXPORT void audio_set_volume(void* ptr, float volume) {
        auto* obj = validated<AudioObject>(ptr);
        if (obj) obj->setVolume(volume);
    }

    WINDOWS_EXPORT bool audio_get_muted(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->getMuted() : false;
    }

    WINDOWS_EXPORT void audio_set_muted(void* ptr, bool muted) {
        auto* obj = validated<AudioObject>(ptr);
        if (obj) obj->setMuted(muted);
    }

    WINDOWS_EXPORT bool audio_get_loop(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->getLoop() : false;
    }

    WINDOWS_EXPORT void audio_set_loop(void* ptr, bool loop) {
        auto* obj = validated<AudioObject>(ptr);
        if (obj) obj->setLoop(loop);
    }

    WINDOWS_EXPORT float audio_get_playback_rate(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->getPlaybackRate() : 1.0f;
    }

    WINDOWS_EXPORT void audio_set_playback_rate(void* ptr, float rate) {
        auto* obj = validated<AudioObject>(ptr);
        if (obj) obj->setPlaybackRate(rate);
    }

    WINDOWS_EXPORT bool audio_get_paused(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->isPaused() : true;
    }

    WINDOWS_EXPORT bool audio_get_ended(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->isEnded() : false;
    }

    WINDOWS_EXPORT uint16_t audio_get_ready_state(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->getReadyState() : 0;
    }

    WINDOWS_EXPORT bool audio_get_has_error(void* ptr) {
        auto* obj = validated<AudioObject>(ptr);
        return obj ? obj->getHasError() : false;
    }

}