# Safety and Privacy Policy — VISIONAID AI

## 1. Core Safety Principles

VISIONAID AI is an **assistive perception aid**, not a replacement for a white cane, guide dog, orientation and mobility training, or human situational awareness.

### Mandatory Safety Limitations

1. **No Guarantee of Hazard Detection:** Computer vision models can miss obstacles due to lighting, occlusion, motion blur, weather, or camera angle.
2. **Approximate Distance Only:** Monocular and smartphone depth estimates are approximate and must never be treated as precision metrology.
3. **Fail-Safe Communication:** Warnings must be concise, prioritized by urgency, and never flood the user with non-critical chatter during hazardous movement.
4. **Phase 0 Status:** No perception, hazard detection, distance estimation, or voice warning features are active in Phase 0.

---

## 2. Privacy by Design

1. **On-Device Processing First:** Camera frames, depth maps, and audio streams are processed locally on the smartphone.
2. **No Default Cloud Upload:** Raw camera video or images must never leave the device without explicit, informed user action.
3. **Minimal Telemetry & Secrets Hygiene:** No API keys, credentials, or user PII are stored in the repository or emitted in logs.
4. **Explicit Permissions:** Future phases requiring camera, microphone, or GPS access (e.g., emergency assistance) will request minimal OS permissions with clear spoken explanations.
