bool currentVsync = true;

int pFullscreenX{},pFullscreenY{};
int pFullscreenW{},pFullscreenH{};

static std::mutex renderMutex;

void render_composited_canvases(SkCanvas* targetCanvas);

void present_composited_frame() {
    // std::lock_guard<std::mutex> lock(renderMutex);

    if (!ready || swapchainSurfaces.empty()) return;

    glfwGetFramebufferSize(window, &width, &height);
    if (width <= 0 || height <= 0) return;

    uint32_t imageIndex = 0;
    if (!VK::acquireNextImage(&imageIndex)) {
        std::cout << "[WARN] present_composited_frame(): Image not acquired!\n";
        renderThreadContext->context->flushAndSubmit(GrSyncCpu::kYes);
        clearSwapchainSurfaces();
        VK::recreateSwapchain(width, height, currentVsync);
        rebuildSwapchainSurfaces();
        return;
    }

    SkCanvas* frameCanvas = swapchainSurfaces[imageIndex]->surface->getCanvas();
    frameCanvas->clear(SK_ColorTRANSPARENT);
    render_composited_canvases(frameCanvas);

    VK::presentImage(
        renderThreadContext->context.get(),
        swapchainSurfaces[imageIndex]->surface.get(),
        imageIndex
    );
}

#ifdef _WIN32
static WNDPROC originalWndProc = nullptr;
static constexpr UINT_PTR MODAL_RENDER_TIMER_ID = 1;

static LRESULT CALLBACK ModalLoopWndProc(HWND hwnd, UINT uMsg, WPARAM wParam, LPARAM lParam) {
    switch (uMsg) {
        case WM_ENTERSIZEMOVE:
            SetTimer(hwnd, MODAL_RENDER_TIMER_ID, 16, nullptr);
            break;

        case WM_EXITSIZEMOVE:
            KillTimer(hwnd, MODAL_RENDER_TIMER_ID);
            break;

        case WM_TIMER:
            if (wParam == MODAL_RENDER_TIMER_ID) {
                present_composited_frame();
                return 0;
            }
            break;
    }
    return CallWindowProc(originalWndProc, hwnd, uMsg, wParam, lParam);
}

static void install_win32_modal_render_hook(GLFWwindow* win) {
    HWND hwnd = glfwGetWin32Window(win);
    if (hwnd) {
        originalWndProc = reinterpret_cast<WNDPROC>(
            SetWindowLongPtr(hwnd, GWLP_WNDPROC, reinterpret_cast<LONG_PTR>(ModalLoopWndProc))
        );
    }
}
#endif

//Helper to get where the window is currently.
GLFWmonitor* getCurrentMonitor(GLFWwindow* window) {
    int winX, winY, winWidth, winHeight;
    glfwGetWindowPos(window, &winX, &winY);
    glfwGetWindowSize(window, &winWidth, &winHeight);

    int monitorCount;
    GLFWmonitor** monitors = glfwGetMonitors(&monitorCount);

    GLFWmonitor* bestMonitor = glfwGetPrimaryMonitor();
    int maxOverlap = 0;

    for (int i = 0; i < monitorCount; i++) {
        int monX, monY;
        glfwGetMonitorPos(monitors[i], &monX, &monY);
        const GLFWvidmode* mode = glfwGetVideoMode(monitors[i]);

        // Calculate intersection rectangle between the window and this monitor
        int overlapX = std::max(0, std::min(winX + winWidth, monX + mode->width) - std::max(winX, monX));
        int overlapY = std::max(0, std::min(winY + winHeight, monY + mode->height) - std::max(winY, monY));
        int overlapArea = overlapX * overlapY;

        if (overlapArea > maxOverlap) {
            maxOverlap = overlapArea;
            bestMonitor = monitors[i];
        }
    }

    return bestMonitor;
}

// void on_window_resize(){
    
//     if (renderThreadContext && renderThreadContext->context) {
//         renderThreadContext->context->flushAndSubmit(GrSyncCpu::kYes);
//     }
//     clearSwapchainSurfaces();
//     VK::recreateSwapchain(width, height, currentVsync);
//     rebuildSwapchainSurfaces();

//     // wPropertiesViewer[0] = true;
//     // wPropertiesViewer[1] = width;
//     // wPropertiesViewer[2] = height;

//     present_composited_frame();
// }

bool fbResized = false;
void window_resize_callback(GLFWwindow* window, int w, int h) {
    if (w <= 0 || h <= 0) return;
    fbResized = true;
    width = w;
    height = h;
}

double prevX = 0;
double prevY = 0;

void cursor_pos_callback(GLFWwindow* window, double xpos, double ypos) {
    mMoveViewer[0] = true;
    mMoveViewer[1] = xpos;
    mMoveViewer[2] = ypos;
    mMoveViewer[3] = xpos - prevX;
    mMoveViewer[4] = ypos - prevY;
    prevX = xpos;
    prevY = ypos;
}

bool clickStarted = false;
void mouse_button_callback(GLFWwindow* window, int button, int action, int mods) {
    if (action == GLFW_PRESS) { // Indicates that the mouse was pressed down.
        clickStarted = (button == GLFW_MOUSE_BUTTON_LEFT) ? true : false;
        mClickViewer[4] += (button == GLFW_MOUSE_BUTTON_LEFT && !((int)mClickViewer[4]&0b1)) ? 0b1 : 0;
        mClickViewer[4] += (button == GLFW_MOUSE_BUTTON_RIGHT && !((int)mClickViewer[4]&0b10)) ? 0b10 : 0;
        mClickViewer[4] += (button == GLFW_MOUSE_BUTTON_MIDDLE && !((int)mClickViewer[4]&0b100)) ? 0b100 : 0;
        // Backwards mouse navigation button
        mClickViewer[4] += (button == GLFW_MOUSE_BUTTON_4 && !((int)mClickViewer[4]&0b1000)) ? 0b1000 : 0;
        // Forward mouse navigation button
        mClickViewer[4] += (button == GLFW_MOUSE_BUTTON_5 && !((int)mClickViewer[4]&0b10000)) ? 0b10000 : 0;
        // Buttons field for mouseMove viewer
        mMoveViewer[5] = mClickViewer[4];

        mDownViewer[0] = true;
        mDownViewer[1] = mMoveViewer[1];
        mDownViewer[2] = mMoveViewer[2];
        switch (button) {
            case GLFW_MOUSE_BUTTON_LEFT: {
                mDownViewer[3] = 0;
                break;
            }
            case GLFW_MOUSE_BUTTON_MIDDLE: {
                mDownViewer[3] = 1;
                break;
            }
            case GLFW_MOUSE_BUTTON_RIGHT: {
                mDownViewer[3] = 2;
                break;
            }
            default: {
                mDownViewer[3] = button;
                break;
            }
        }
        mDownViewer[4] = mClickViewer[4];
        mDownViewer[5] = kDownViewer[3];
        mDownViewer[6] = kDownViewer[4];
        mDownViewer[7] = kDownViewer[5];
        mDownViewer[8] = kDownViewer[6];
    } 
    if (action == GLFW_RELEASE) {
        mClickViewer[4] -= (button == GLFW_MOUSE_BUTTON_LEFT && (int)mClickViewer[4]&0b1) ? 0b1 : 0;
        mClickViewer[4] -= (button == GLFW_MOUSE_BUTTON_RIGHT && (int)mClickViewer[4]&0b10) ? 0b10 : 0;
        mClickViewer[4] -= (button == GLFW_MOUSE_BUTTON_MIDDLE && (int)mClickViewer[4]&0b100) ? 0b100 : 0;
        // Backwards mouse navigation button
        mClickViewer[4] -= (button == GLFW_MOUSE_BUTTON_4 && (int)mClickViewer[4]&0b1000) ? 0b1000 : 0;
        // Forward mouse navigation button
        mClickViewer[4] -= (button == GLFW_MOUSE_BUTTON_5 && (int)mClickViewer[4]&0b10000) ? 0b10000 : 0;
        // Buttons field for mouseMove viewer
        mMoveViewer[5] = mClickViewer[4];

        mUpViewer[0] = true;
        mUpViewer[1] = mMoveViewer[1];
        mUpViewer[2] = mMoveViewer[2];
        mUpViewer[4] = mClickViewer[4];
        mUpViewer[5] = kDownViewer[3];
        mUpViewer[6] = kDownViewer[4];
        mUpViewer[7] = kDownViewer[5];
        mUpViewer[8] = kDownViewer[6];
    }
    // Mouse pressed down was done and now is being released? Then mark the event as dirty so it can be triggered on js window.
    if (button == GLFW_MOUSE_BUTTON_LEFT && clickStarted == true && action == GLFW_RELEASE) {
        mClickViewer[0] = true;
        clickStarted = false;
        mClickViewer[1] = mMoveViewer[1];
        mClickViewer[2] = mMoveViewer[2];
        
        // shift key pressed
        mClickViewer[5] = (mods&0b1) ? true : false;
        // ctrl key pressed
        mClickViewer[6] = (mods&0b10) ? true : false;
        // alt key pressed
        mClickViewer[7] = (mods&0b100) ? true : false;
        // meta key pressed
        mClickViewer[8] = (mods&0b1000) ? true : false;
    }
}

void keyboard_key_callback(GLFWwindow* window, int key, int scancode, int action, int mods) {
    if (action == GLFW_PRESS || action == 2) {
        kDownViewer[0] = true;
        kDownViewer[1] = false;
        kDownViewer[2] = key;
        
        // shift key pressed
        kDownViewer[3] = (mods&0b1) ? true : false;
        // ctrl key pressed
        kDownViewer[4] = (mods&0b10) ? true : false;
        // alt key pressed
        kDownViewer[5] = (mods&0b100) ? true : false;
        // meta key pressed
        kDownViewer[6] = (mods&0b1000) ? true : false;
    }
    if (action == 2) {
        kDownViewer[1] = true;
    }
    if (action == GLFW_RELEASE) {
        kUpViewer[0] = true;
        kUpViewer[1] = false;
        kUpViewer[2] = key;
        
        // shift key pressed
        kUpViewer[3] = (mods&0b1) ? true : false;
        // ctrl key pressed
        kUpViewer[4] = (mods&0b10) ? true : false;
        // alt key pressed
        kUpViewer[5] = (mods&0b100) ? true : false;
        // meta key pressed
        kUpViewer[6] = (mods&0b1000) ? true : false;
    }
}

void window_input_callback(GLFWwindow* window, uint32_t codepoint) {
    wInputViewer[0] = true;
    wInputViewer[1] = codepoint;
}

void window_scroll_callback(GLFWwindow* window, double xoffset, double yoffset) {
    mWheelViewer[0] = true;
    mWheelViewer[1] = xoffset;
    mWheelViewer[2] = yoffset;
}
void window_focus_callback(GLFWwindow* window, int focused) {
    if (focused) {
        wPropertiesViewer[4] = true;
    }else {
        wPropertiesViewer[5] = true;
    }
}

void render_composited_canvases(SkCanvas* targetCanvas) {
    for (auto element : canvases) {
        std::lock_guard<std::mutex> lock(element->mutex);
        #ifndef __APPLE__
        if (element->hasBackendTex) {
            auto img = SkImages::BorrowTextureFrom(
                renderThreadContext->context.get(),
                element->renderBackendTex,
                kTopLeft_GrSurfaceOrigin,
                kN32_SkColorType,
                kPremul_SkAlphaType,
                nullptr
            );
            if (img) {
                targetCanvas->drawImageRect(
                    img,
                    SkRect::MakeXYWH(0, 0, img->width(), img->height()),
                    SkFilterMode::kNearest
                );
            }
        } else {
            targetCanvas->drawImage(element->renderSurface->makeTemporaryImage(), 0, 0);
        }
        #else
        targetCanvas->drawImage(element->renderSurface->makeTemporaryImage(), 0, 0);
        #endif
    }
}

typedef int (*JSCallback_WRefresh)(int);

extern "C" {
    WINDOWS_EXPORT void create_window(int w, int h, const char* title) {
    }

    WINDOWS_EXPORT void glfw_init() {
        #ifdef __APPLE__
        glfwInitVulkanLoader(vkGetInstanceProcAddr);
        #endif
        
        if (!glfwInit()) {
            std::cerr << "Couldn't initialize GLFW...\n";
            return;
        }
        if (!glfwVulkanSupported()) {
            std::cerr << "Vulkan is not supported on this system...\n";
            return;
        }

        // Tell GLFW not to create an OpenGL context
        glfwWindowHint(GLFW_CLIENT_API, GLFW_NO_API);

        g_clearColor.setColor(SK_ColorTRANSPARENT);
        g_clearColor.setStyle(SkPaint::kFill_Style);
        g_clearColor.setBlendMode(SkBlendMode::kClear);
        g_clearColor.setAntiAlias(1);
        g_noAlphaClearColor.setColor(SK_ColorBLACK);
        g_noAlphaClearColor.setStyle(SkPaint::kFill_Style);
        g_noAlphaClearColor.setAntiAlias(1);
        pImageDataColor.setBlendMode(SkBlendMode::kSrc);

        std::cout << "[OK] glfw_init()\n";
    }

    WINDOWS_EXPORT void set_vsync(bool v) {
        vsyncQueue.push_back(v);
    }

    #ifndef __APPLE__
    // Called in the bun worker thread (Windows & Linux)
    WINDOWS_EXPORT void setup_render_thread(int w, int h, const char* title, JSCallback_WRefresh onrefresh, bool vsync) {
        width = w;
        height = h;
        currentVsync = vsync;

        window = glfwCreateWindow(width, height, title, NULL, NULL);
        if (!window) {
            std::cerr << "Couldn't initialize Window...\n";
            const char* desc;
            int code = glfwGetError(&desc);
            std::cerr << "GLFW error " << code << ": " << (desc ? desc : "unknown") << "\n";
            glfwTerminate();
            return;
        }

        #ifdef _WIN32
        install_win32_modal_render_hook(window);
        #endif

        glfwSetFramebufferSizeCallback(window, window_resize_callback);
        glfwSetCursorPosCallback(window, cursor_pos_callback);
        glfwSetMouseButtonCallback(window, mouse_button_callback);
        glfwSetKeyCallback(window, keyboard_key_callback);
        glfwSetScrollCallback(window, window_scroll_callback);
        glfwSetWindowRefreshCallback(window, [](GLFWwindow*) {
            present_composited_frame();
        });
        glfwSetWindowFocusCallback(window, window_focus_callback);
        glfwSetCharCallback(window, window_input_callback);

        if (!VK::initCore()) {
            std::cerr << "[CRIT_ERR] Failed to initialize Vulkan core!\n";
            return;
        }

        renderThreadContext = new ContextWrapper(VK::createRenderThreadContext());
        if (!renderThreadContext->context) {
            std::cerr << "[CRIT_ERR] Render thread Vulkan context was not created!\n";
            return;
        }

        glfwGetFramebufferSize(window, &width, &height);
        currentWidth = width;
        currentHeight = height;

        if (!VK::initWindowSurface(window, width, height, currentVsync)) {
            std::cerr << "[CRIT_ERR] Vulkan swapchain was not created!\n";
            return;
        }

        rebuildSwapchainSurfaces();
        if (swapchainSurfaces.empty() || !swapchainSurfaces[0]->surface) {
            std::cerr << "[CRIT_ERR] Swapchain surfaces were not created!\n";
            return;
        }

        ready = true;

        while (!(wPropertiesViewer[3] = glfwWindowShouldClose(window))) {
            glfwPollEvents();

            if (!vsyncQueue.empty() || fbResized) {
                std::lock_guard<std::mutex> lock(renderMutex);
                //Condition is ambiguous, so if framebuffer was resized and the queue is empty it segfaults
                if (!vsyncQueue.empty()) {
                    currentVsync = vsyncQueue.back();
                    vsyncQueue.clear();
                };
                if (fbResized) {
                    wPropertiesViewer[0] = true;
                    wPropertiesViewer[1] = width;
                    wPropertiesViewer[2] = height;
                    fbResized = false;
                }
                renderThreadContext->context->flushAndSubmit(GrSyncCpu::kYes);
                clearSwapchainSurfaces();
                VK::recreateSwapchain(width, height, currentVsync);
                rebuildSwapchainSurfaces();
            }
            if (currentVsync == true) onrefresh(0);
            present_composited_frame();
            frameReady = false;
        }
        onrefresh(2);
    }

    WINDOWS_EXPORT bool canvas_init_gpu_context() {
        if (!VK::initCore()) return false;
        mainThreadCtx = new ContextWrapper(VK::createMainThreadContext());
        gpuContextReady = (mainThreadCtx && mainThreadCtx->context);

        if (gpuContextReady) {
            std::cout << "[OK] canvas_init_gpu_context()\n";
        } else {
            std::cerr << "[ERR] canvas_init_gpu_context() failed!\n";
        }
        return gpuContextReady;
    }
    #else
    WINDOWS_EXPORT void setup_render_thread(int w, int h, const char* title, JSCallback_WRefresh onrefresh, bool vsync) {
        width = w;
        height = h;
        currentVsync = vsync;

        window = glfwCreateWindow(width, height, title, NULL, NULL);
        if (!window) {
            std::cerr << "Couldn't initialize Window...\n";
            const char* desc;
            int code = glfwGetError(&desc);
            std::cerr << "GLFW error " << code << ": " << (desc ? desc : "unknown") << "\n";
            glfwTerminate();
            return;
        }

        glfwSetFramebufferSizeCallback(window, window_resize_callback);
        glfwSetCursorPosCallback(window, cursor_pos_callback);
        glfwSetMouseButtonCallback(window, mouse_button_callback);
        glfwSetKeyCallback(window, keyboard_key_callback);
        glfwSetScrollCallback(window, window_scroll_callback);
        glfwSetWindowRefreshCallback(window, [](GLFWwindow*) {
            present_composited_frame();
        });
        glfwSetWindowFocusCallback(window, window_focus_callback);
        glfwSetCharCallback(window, window_input_callback);

        if (!VK::initCore()) return;
        renderThreadContext = new ContextWrapper(VK::createRenderThreadContext());
        if (!renderThreadContext->context) return;

        glfwGetFramebufferSize(window, &width, &height);
        currentWidth = width;
        currentHeight = height;

        if (!VK::initWindowSurface(window, width, height, currentVsync)) return;
        rebuildSwapchainSurfaces();
        if (swapchainSurfaces.empty()) return;

        ready = true;
    }

    WINDOWS_EXPORT bool canvas_init_gpu_context() { return false; }
    #endif

    WINDOWS_EXPORT void canvas_flush_gpu() {
        #ifdef __APPLE__
        if (!renderThreadContext || !renderThreadContext->context) return;
        std::lock_guard<std::mutex> lock(renderMutex);
        for (auto* element : canvases) {
            std::lock_guard<std::mutex> cLock(element->mutex);
            if (element->isImmediate) element->commit();
            if (element->workSurface) {
                renderThreadContext->context->flush(element->workSurface.get());
            }
            if (element->renderSurface) {
                renderThreadContext->context->flush(element->renderSurface.get());
            }
        }
        renderThreadContext->context->flushAndSubmit(GrSyncCpu::kNo);
        #else
        if (!gpuContextReady) return;
        std::lock_guard<std::mutex> lock(renderMutex);
        VK::flushAndSyncMainContext(mainThreadCtx->context.get());
        #endif
    }

    WINDOWS_EXPORT void update_window() {
    #ifdef __APPLE__
        if (!ready || !window) return;
        void* pool = objc_autoreleasePoolPush();

        wPropertiesViewer[3] = glfwWindowShouldClose(window);
        if (!glfwWindowShouldClose(window)) {
            glfwPollEvents();

            if (!vsyncQueue.empty() || fbResized) {
                std::lock_guard<std::mutex> lock(renderMutex);
                //Condition is ambiguous, so if framebuffer was resized and the queue is empty it segfaults
                if (!vsyncQueue.empty()) {
                    currentVsync = vsyncQueue.back();
                    vsyncQueue.clear();
                };
                if (fbResized) {
                    wPropertiesViewer[0] = true;
                    wPropertiesViewer[1] = width;
                    wPropertiesViewer[2] = height;
                    fbResized = false;
                }
                renderThreadContext->context->flushAndSubmit(GrSyncCpu::kYes);
                clearSwapchainSurfaces();
                VK::recreateSwapchain(width, height, currentVsync);
                rebuildSwapchainSurfaces();
            }

            if (renderThreadContext && renderThreadContext->context) {
                for (auto* element : canvases) {
                    std::lock_guard<std::mutex> cLock(element->mutex);
                    if (element->isImmediate) element->commit();
                }
            }

            present_composited_frame();
        }

        objc_autoreleasePoolPop(pool);
    #endif
    }

    WINDOWS_EXPORT void destroy_window() {
        std::lock_guard<std::mutex> lock(renderMutex);
        ready = false;
        VK::waitIdle();
        clearSwapchainSurfaces();
        canvas_destroy_all();

        if (renderThreadContext) {
            delete renderThreadContext;
            renderThreadContext = nullptr;
        }
        #ifndef __APPLE__
        if (mainThreadCtx) {
            delete mainThreadCtx;
            mainThreadCtx = nullptr;
            gpuContextReady = false;
        }
        #endif

        VK::shutdown();
        glfwDestroyWindow(window);
        glfwTerminate();
    }

    // WINDOWS_EXPORT void window_toggle_fullscreen() {
    //     if (!isFullscreen) {
    //         GLFWmonitor* monitor = getCurrentMonitor(window);
    //         const GLFWvidmode* mode = glfwGetVideoMode(monitor);
    //         glfwGetWindowPos(window,&pFullscreenX,&pFullscreenY);
    //         // Switch to fullscreen
    //         glfwSetWindowMonitor(
    //             window, 
    //             monitor, 
    //             0, 0, 
    //             mode->width, mode->height, 
    //             mode->refreshRate
    //         );
    //     } else {
    //         // Switch back to windowed mode (e.g., 1280x720 at position 100, 100)
    //         glfwSetWindowMonitor(
    //             window, 
    //             NULL, 
    //             pFullscreenX, pFullscreenY, 
    //             1280, 720, 
    //             GLFW_DONT_CARE
    //         );
    //     }
    // }
    WINDOWS_EXPORT void window_set_fullscreen(int32_t value) {
        bool enable = (value != 0);

        if (enable) {
            // Save windowed size on ALL platforms (glfwGetWindowSize works on Wayland)
            glfwGetWindowSize(window, &pFullscreenW, &pFullscreenH);

            if (glfwGetPlatform() == GLFW_PLATFORM_WAYLAND) {
                GLFWmonitor* monitor = glfwGetPrimaryMonitor();
                const GLFWvidmode* mode = glfwGetVideoMode(monitor);
                glfwSetWindowMonitor(window, monitor, 0, 0, mode->width, mode->height, mode->refreshRate);
            } else {
                GLFWmonitor* monitor = getCurrentMonitor(window);
                const GLFWvidmode* mode = glfwGetVideoMode(monitor);
                glfwGetWindowPos(window, &pFullscreenX, &pFullscreenY);
                glfwSetWindowMonitor(window, monitor, 0, 0, mode->width, mode->height, mode->refreshRate);
            }
        } else {
            int restoreW = (pFullscreenW > 0) ? pFullscreenW : 800;
            int restoreH = (pFullscreenH > 0) ? pFullscreenH : 600;

            if (glfwGetPlatform() == GLFW_PLATFORM_WAYLAND) {
                glfwSetWindowMonitor(window, NULL, 0, 0, restoreW, restoreH, GLFW_DONT_CARE);
                glfwSetWindowSize(window, restoreW, restoreH);
            } else {
                glfwSetWindowMonitor(window, NULL, pFullscreenX, pFullscreenY, restoreW, restoreH, GLFW_DONT_CARE);
            }
        }
    }

    WINDOWS_EXPORT const char* get_clipboard_contents() {
        return glfwGetClipboardString(window);
    }

}