use std::cell::Cell;

use wasm_bindgen::prelude::*;
use web_sys::{
    AudioBuffer, AudioContext, AudioContextState, AudioNode, AudioScheduledSourceNode,
    BiquadFilterType, DistanceModelType, OscillatorType, PanningModelType,
};

#[derive(Clone, Copy)]
enum SoundSource {
    White,
    Pink,
    Brown,
    Sine,
    Triangle,
    Sawtooth,
}

struct VoiceSpec {
    source: SoundSource,
    freq: f64,
    sweep: Option<f64>,
    filter_type: BiquadFilterType,
    filter_freq: Option<f64>,
    filter_sweep: Option<f64>,
    q: f64,
    gain: f64,
    attack: f64,
    decay: f64,
    sustain: f64,
    release: f64,
    delay: f64,
    wet_send: f64,
    pos: Option<[f64; 3]>,
    pitch_jitter: f64,
}

impl Default for VoiceSpec {
    fn default() -> Self {
        Self {
            source: SoundSource::Pink,
            freq: 800.0,
            sweep: None,
            filter_type: BiquadFilterType::Bandpass,
            filter_freq: None,
            filter_sweep: None,
            q: 1.0,
            gain: 0.12,
            attack: 0.004,
            decay: 0.08,
            sustain: 0.0001,
            release: 0.06,
            delay: 0.0,
            wet_send: 0.65,
            pos: None,
            pitch_jitter: 0.05,
        }
    }
}

fn rand01() -> f64 {
    js_sys::Math::random()
}

fn jitter(val: f64, pct: f64, min_val: f64) -> f64 {
    (val * (1.0 + (rand01() * 2.0 - 1.0) * pct)).max(min_val)
}

fn now_perf_ms() -> f64 {
    web_sys::window()
        .and_then(|w| w.performance())
        .map_or(0.0, |p| p.now())
}

fn create_noise_buffer(
    ctx: &AudioContext,
    seconds: f64,
    color: SoundSource,
) -> Result<AudioBuffer, JsValue> {
    let sr = ctx.sample_rate();
    let len = (f64::from(sr) * seconds).floor().max(1.0) as usize;
    let buf = ctx.create_buffer(1, len as u32, sr)?;
    let mut data = vec![0.0f32; len];

    match color {
        SoundSource::White => {
            for sample in &mut data {
                *sample = (rand01() * 2.0 - 1.0) as f32;
            }
        }
        SoundSource::Pink => {
            let (mut b0, mut b1, mut b2, mut b3, mut b4, mut b5, mut b6) =
                (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
            for sample in &mut data {
                let w = rand01() * 2.0 - 1.0;
                b0 = 0.99886 * b0 + w * 0.055_517_9;
                b1 = 0.99332 * b1 + w * 0.075_075_9;
                b2 = 0.96900 * b2 + w * 0.153_852_0;
                b3 = 0.86650 * b3 + w * 0.310_485_6;
                b4 = 0.55000 * b4 + w * 0.532_952_2;
                b5 = -0.7616 * b5 - w * 0.016_898_0;
                *sample = ((b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11) as f32;
                b6 = w * 0.115_926;
            }
        }
        _ => {
            let mut last = 0.0f64;
            for sample in &mut data {
                let w = rand01() * 2.0 - 1.0;
                last = (last + 0.02 * w) / 1.02;
                *sample = (last * 3.4).clamp(-1.0, 1.0) as f32;
            }
        }
    }

    buf.copy_to_channel(&data, 0)?;
    Ok(buf)
}

/// Moteur de synthèse audio 100 % procédural compilé en WebAssembly (Web Audio API pure).
#[wasm_bindgen]
pub struct WasmProceduralAudio {
    ctx: AudioContext,
    dry_out: AudioNode,
    wet_out: Option<AudioNode>,
    white_buf: AudioBuffer,
    pink_buf: AudioBuffer,
    brown_buf: AudioBuffer,
    step_side: Cell<u32>,
    last_hover_at: Cell<f64>,
}

#[wasm_bindgen]
impl WasmProceduralAudio {
    #[wasm_bindgen(constructor)]
    pub fn new(
        ctx: AudioContext,
        dry_out: AudioNode,
        wet_out: Option<AudioNode>,
    ) -> Result<WasmProceduralAudio, JsValue> {
        let white_buf = create_noise_buffer(&ctx, 2.0, SoundSource::White)?;
        let pink_buf = create_noise_buffer(&ctx, 2.0, SoundSource::Pink)?;
        let brown_buf = create_noise_buffer(&ctx, 2.0, SoundSource::Brown)?;
        Ok(Self {
            ctx,
            dry_out,
            wet_out,
            white_buf,
            pink_buf,
            brown_buf,
            step_side: Cell::new(0),
            last_hover_at: Cell::new(0.0),
        })
    }

    fn trigger_voice(&self, spec: VoiceSpec) {
        if self.ctx.state() != AudioContextState::Running {
            return;
        }
        let t0 = self.ctx.current_time() + spec.delay.max(0.0);
        let total_dur = (spec.attack + spec.decay + spec.release).max(0.02);
        let peak_gain = jitter(spec.gain, 0.07, 0.0001) as f32;
        let f0 = jitter(spec.freq, spec.pitch_jitter, 20.0) as f32;

        let mut cleanup_nodes: Vec<AudioNode> = Vec::with_capacity(5);

        let (src_node, buf_opt, osc_opt, is_noise) = match spec.source {
            SoundSource::White | SoundSource::Pink | SoundSource::Brown => {
                let Ok(src) = self.ctx.create_buffer_source() else {
                    return;
                };
                let buf = match spec.source {
                    SoundSource::White => &self.white_buf,
                    SoundSource::Brown => &self.brown_buf,
                    _ => &self.pink_buf,
                };
                src.set_buffer(Some(buf));
                src.set_loop(true);
                let rate = (1.0 + (rand01() * 2.0 - 1.0) * spec.pitch_jitter) as f32;
                let _ = src.playback_rate().set_value_at_time(rate, t0);
                let node: AudioNode = src.clone().into();
                (node, Some(src), None, true)
            }
            SoundSource::Sine | SoundSource::Triangle | SoundSource::Sawtooth => {
                let Ok(osc) = self.ctx.create_oscillator() else {
                    return;
                };
                osc.set_type(match spec.source {
                    SoundSource::Triangle => OscillatorType::Triangle,
                    SoundSource::Sawtooth => OscillatorType::Sawtooth,
                    _ => OscillatorType::Sine,
                });
                let _ = osc.frequency().set_value_at_time(f0, t0);
                if let Some(sw) = spec.sweep {
                    let target = jitter(sw, spec.pitch_jitter, 20.0) as f32;
                    let _ = osc
                        .frequency()
                        .exponential_ramp_to_value_at_time(target, t0 + total_dur);
                }
                let node: AudioNode = osc.clone().into();
                (node, None, Some(osc), false)
            }
        };
        cleanup_nodes.push(src_node.clone());

        let Ok(flt) = self.ctx.create_biquad_filter() else {
            return;
        };
        flt.set_type(spec.filter_type);
        let ff0 = spec
            .filter_freq
            .map_or(f0, |ff| jitter(ff, spec.pitch_jitter, 20.0) as f32);
        let _ = flt.frequency().set_value_at_time(ff0, t0);
        if let Some(fsw) = spec.filter_sweep {
            let target = jitter(fsw, spec.pitch_jitter, 30.0) as f32;
            let _ = flt
                .frequency()
                .exponential_ramp_to_value_at_time(target, t0 + total_dur);
        }
        let _ = flt.q().set_value_at_time(spec.q as f32, t0);
        let flt_node: AudioNode = flt.into();
        cleanup_nodes.push(flt_node.clone());

        let Ok(env) = self.ctx.create_gain() else {
            return;
        };
        let sus_level = (peak_gain * spec.sustain as f32).max(0.0001);
        let g = env.gain();
        let _ = g.set_value_at_time(0.0001, t0);
        let _ = g.exponential_ramp_to_value_at_time(peak_gain, t0 + spec.attack.max(0.002));
        if spec.sustain > 0.01 && spec.decay > 0.002 {
            let _ = g.exponential_ramp_to_value_at_time(sus_level, t0 + spec.attack + spec.decay);
            let _ = g.exponential_ramp_to_value_at_time(0.0001, t0 + total_dur);
        } else {
            let _ = g.exponential_ramp_to_value_at_time(0.0001, t0 + total_dur);
        }
        let env_node: AudioNode = env.into();
        cleanup_nodes.push(env_node.clone());

        let Ok(_) = src_node.connect_with_audio_node(&flt_node) else {
            return;
        };
        let Ok(_) = flt_node.connect_with_audio_node(&env_node) else {
            return;
        };

        let out_node = if let Some(p) = spec.pos {
            let Ok(panner) = self.ctx.create_panner() else {
                return;
            };
            panner.set_panning_model(PanningModelType::Hrtf);
            panner.set_distance_model(DistanceModelType::Inverse);
            panner.set_ref_distance(1.6);
            panner.set_max_distance(24.0);
            panner.set_rolloff_factor(1.2);
            let _ = panner.position_x().set_value_at_time(p[0] as f32, t0);
            let _ = panner.position_y().set_value_at_time(p[1] as f32, t0);
            let _ = panner.position_z().set_value_at_time(p[2] as f32, t0);
            let p_node: AudioNode = panner.into();
            let _ = env_node.connect_with_audio_node(&p_node);
            cleanup_nodes.push(p_node.clone());
            p_node
        } else {
            env_node
        };

        let _ = out_node.connect_with_audio_node(&self.dry_out);
        if let Some(wet_out) = &self.wet_out
            && spec.wet_send > 0.0
            && let Ok(send) = self.ctx.create_gain()
        {
            let _ = send.gain().set_value_at_time(spec.wet_send as f32, t0);
            let send_node: AudioNode = send.into();
            let _ = out_node.connect_with_audio_node(&send_node);
            let _ = send_node.connect_with_audio_node(wet_out);
            cleanup_nodes.push(send_node);
        }

        let on_ended = Closure::once_into_js(move || {
            for node in cleanup_nodes {
                let _ = node.disconnect();
            }
        });

        if let Some(src) = buf_opt {
            let sched: &AudioScheduledSourceNode = src.as_ref();
            sched.set_onended(Some(on_ended.unchecked_ref()));
            let offset = if is_noise { rand01() * 1.4 } else { 0.0 };
            let _ = src.start_with_when_and_grain_offset(t0, offset);
            let _ = sched.stop_with_when(t0 + total_dur + 0.03);
        } else if let Some(osc) = osc_opt {
            let sched: &AudioScheduledSourceNode = osc.as_ref();
            sched.set_onended(Some(on_ended.unchecked_ref()));
            let _ = sched.start_with_when(t0);
            let _ = sched.stop_with_when(t0 + total_dur + 0.03);
        }
    }

    pub fn play_footstep(&self, surface: &str, speed_norm: f64) {
        let side = self.step_side.get();
        self.step_side.set(side.wrapping_add(1));
        let side_gain = if side.is_multiple_of(2) { 1.0 } else { 0.88 };
        let g = 0.14 * side_gain * speed_norm.clamp(0.65, 1.35);

        match surface {
            "gravel" | "stone" => {
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::Brown,
                    filter_type: BiquadFilterType::Lowpass,
                    filter_freq: Some(165.0),
                    gain: g * 0.72,
                    attack: 0.003,
                    decay: 0.05,
                    release: 0.035,
                    wet_send: 0.12,
                    ..Default::default()
                });
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::Pink,
                    filter_type: BiquadFilterType::Bandpass,
                    filter_freq: Some(1950.0),
                    q: 1.4,
                    gain: g * 0.42,
                    attack: 0.004,
                    decay: 0.038,
                    release: 0.032,
                    wet_send: 0.15,
                    ..Default::default()
                });
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::White,
                    filter_type: BiquadFilterType::Bandpass,
                    filter_freq: Some(3600.0),
                    q: 2.2,
                    gain: g * 0.18,
                    attack: 0.002,
                    decay: 0.025,
                    release: 0.022,
                    delay: 0.018,
                    wet_send: 0.12,
                    ..Default::default()
                });
            }
            "parquet" => {
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::Brown,
                    filter_type: BiquadFilterType::Lowpass,
                    filter_freq: Some(145.0),
                    gain: g * 0.92,
                    attack: 0.003,
                    decay: 0.055,
                    release: 0.045,
                    wet_send: 0.55,
                    ..Default::default()
                });
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::Pink,
                    filter_type: BiquadFilterType::Bandpass,
                    filter_freq: Some(860.0),
                    q: 2.0,
                    gain: g * 0.34,
                    attack: 0.002,
                    decay: 0.032,
                    release: 0.028,
                    wet_send: 0.45,
                    ..Default::default()
                });
                if rand01() < 0.09 {
                    self.trigger_voice(VoiceSpec {
                        source: SoundSource::Triangle,
                        freq: 380.0,
                        sweep: Some(295.0),
                        filter_type: BiquadFilterType::Bandpass,
                        filter_freq: Some(520.0),
                        q: 5.5,
                        gain: g * 0.22,
                        attack: 0.018,
                        decay: 0.12,
                        release: 0.10,
                        delay: 0.02,
                        wet_send: 0.6,
                        ..Default::default()
                    });
                }
            }
            "marble" => {
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::Brown,
                    filter_type: BiquadFilterType::Lowpass,
                    filter_freq: Some(210.0),
                    gain: g * 0.58,
                    attack: 0.002,
                    decay: 0.04,
                    release: 0.035,
                    wet_send: 0.72,
                    ..Default::default()
                });
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::Pink,
                    filter_type: BiquadFilterType::Bandpass,
                    filter_freq: Some(2450.0),
                    q: 1.8,
                    gain: g * 0.40,
                    attack: 0.002,
                    decay: 0.028,
                    release: 0.028,
                    wet_send: 0.82,
                    ..Default::default()
                });
            }
            "tile" => {
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::Brown,
                    filter_type: BiquadFilterType::Lowpass,
                    filter_freq: Some(260.0),
                    gain: g * 0.46,
                    attack: 0.002,
                    decay: 0.032,
                    release: 0.028,
                    wet_send: 0.9,
                    ..Default::default()
                });
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::White,
                    filter_type: BiquadFilterType::Bandpass,
                    filter_freq: Some(2950.0),
                    q: 2.3,
                    gain: g * 0.36,
                    attack: 0.002,
                    decay: 0.024,
                    release: 0.026,
                    wet_send: 1.0,
                    ..Default::default()
                });
            }
            _ => {
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::Pink,
                    filter_type: BiquadFilterType::Lowpass,
                    filter_freq: Some(560.0),
                    gain: g * 0.62,
                    attack: 0.003,
                    decay: 0.045,
                    release: 0.035,
                    wet_send: 0.42,
                    ..Default::default()
                });
            }
        }
    }

    pub fn play_cartel_open(&self) {
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Pink,
            filter_type: BiquadFilterType::Bandpass,
            filter_freq: Some(1650.0),
            filter_sweep: Some(3100.0),
            q: 0.9,
            gain: 0.055,
            attack: 0.014,
            decay: 0.085,
            release: 0.09,
            wet_send: 0.25,
            ..Default::default()
        });
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Triangle,
            freq: 1180.0,
            sweep: Some(920.0),
            filter_type: BiquadFilterType::Lowpass,
            filter_freq: Some(2200.0),
            gain: 0.032,
            attack: 0.002,
            decay: 0.022,
            release: 0.018,
            wet_send: 0.15,
            ..Default::default()
        });
    }

    pub fn play_cartel_close(&self) {
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Pink,
            filter_type: BiquadFilterType::Bandpass,
            filter_freq: Some(2200.0),
            filter_sweep: Some(1050.0),
            q: 1.0,
            gain: 0.042,
            attack: 0.008,
            decay: 0.06,
            release: 0.065,
            wet_send: 0.2,
            ..Default::default()
        });
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Triangle,
            freq: 760.0,
            sweep: Some(540.0),
            filter_type: BiquadFilterType::Lowpass,
            filter_freq: Some(1500.0),
            gain: 0.024,
            attack: 0.002,
            decay: 0.018,
            release: 0.016,
            wet_send: 0.1,
            ..Default::default()
        });
    }

    pub fn play_hover(&self) {
        let now = now_perf_ms();
        if now - self.last_hover_at.get() < 110.0 {
            return;
        }
        self.last_hover_at.set(now);
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Sine,
            freq: 1480.0,
            filter_type: BiquadFilterType::Lowpass,
            filter_freq: Some(3200.0),
            gain: 0.018,
            attack: 0.005,
            decay: 0.045,
            release: 0.075,
            wet_send: 0.35,
            pitch_jitter: 0.04,
            ..Default::default()
        });
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Sine,
            freq: 2220.0,
            filter_type: BiquadFilterType::Lowpass,
            filter_freq: Some(3800.0),
            gain: 0.008,
            attack: 0.006,
            decay: 0.035,
            release: 0.055,
            delay: 0.012,
            wet_send: 0.35,
            pitch_jitter: 0.04,
            ..Default::default()
        });
    }

    pub fn play_teleport(&self) {
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Pink,
            filter_type: BiquadFilterType::Bandpass,
            filter_freq: Some(340.0),
            filter_sweep: Some(1350.0),
            q: 1.4,
            gain: 0.065,
            attack: 0.09,
            decay: 0.12,
            release: 0.18,
            wet_send: 0.55,
            ..Default::default()
        });
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Pink,
            filter_type: BiquadFilterType::Bandpass,
            filter_freq: Some(1100.0),
            filter_sweep: Some(420.0),
            q: 1.2,
            gain: 0.045,
            attack: 0.06,
            decay: 0.10,
            release: 0.16,
            delay: 0.14,
            wet_send: 0.55,
            ..Default::default()
        });
    }

    pub fn play_click(&self) {
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Pink,
            filter_type: BiquadFilterType::Bandpass,
            filter_freq: Some(1750.0),
            q: 2.6,
            gain: 0.055,
            attack: 0.002,
            decay: 0.022,
            release: 0.018,
            wet_send: 0.15,
            ..Default::default()
        });
    }

    pub fn play_door(&self, kind: &str) {
        if kind == "monumental" {
            self.trigger_voice(VoiceSpec {
                source: SoundSource::Sawtooth,
                freq: 138.0,
                sweep: Some(92.0),
                filter_type: BiquadFilterType::Bandpass,
                filter_freq: Some(210.0),
                q: 7.5,
                gain: 0.048,
                attack: 0.28,
                decay: 0.85,
                release: 0.75,
                wet_send: 0.65,
                ..Default::default()
            });
            self.trigger_voice(VoiceSpec {
                source: SoundSource::Sawtooth,
                freq: 228.0,
                sweep: Some(174.0),
                filter_type: BiquadFilterType::Bandpass,
                filter_freq: Some(340.0),
                q: 9.0,
                gain: 0.024,
                attack: 0.35,
                decay: 0.75,
                release: 0.65,
                delay: 0.18,
                wet_send: 0.65,
                ..Default::default()
            });
            self.trigger_voice(VoiceSpec {
                source: SoundSource::Brown,
                filter_type: BiquadFilterType::Lowpass,
                filter_freq: Some(95.0),
                gain: 0.19,
                attack: 0.01,
                decay: 0.18,
                release: 0.28,
                delay: 2.25,
                wet_send: 0.75,
                ..Default::default()
            });
            return;
        }
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Triangle,
            freq: 2150.0,
            sweep: Some(1380.0),
            filter_type: BiquadFilterType::Bandpass,
            filter_freq: Some(2200.0),
            q: 3.2,
            gain: 0.036,
            attack: 0.002,
            decay: 0.024,
            release: 0.02,
            wet_send: 0.45,
            ..Default::default()
        });
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Pink,
            filter_type: BiquadFilterType::Bandpass,
            filter_freq: Some(680.0),
            q: 1.8,
            gain: 0.032,
            attack: 0.003,
            decay: 0.028,
            release: 0.025,
            delay: 0.024,
            wet_send: 0.45,
            ..Default::default()
        });
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Brown,
            filter_type: BiquadFilterType::Lowpass,
            filter_freq: Some(195.0),
            filter_sweep: Some(115.0),
            gain: 0.055,
            attack: 0.025,
            decay: 0.11,
            release: 0.12,
            delay: 0.05,
            wet_send: 0.6,
            ..Default::default()
        });
    }

    pub fn play_collect(&self, x: f64, y: f64, z: f64) {
        let pos = Some([x, y, z]);
        for (i, fq) in [1318.5, 1568.0, 1975.5, 2637.0].into_iter().enumerate() {
            let delay = (i as f64) * 0.085;
            self.trigger_voice(VoiceSpec {
                source: SoundSource::Sine,
                freq: fq,
                filter_type: BiquadFilterType::Lowpass,
                filter_freq: Some(5500.0),
                gain: 0.11,
                attack: 0.004,
                decay: 0.4,
                release: 0.55,
                delay,
                pos,
                wet_send: 0.85,
                pitch_jitter: 0.01,
                ..Default::default()
            });
            self.trigger_voice(VoiceSpec {
                source: SoundSource::Sine,
                freq: fq * 2.005,
                filter_type: BiquadFilterType::Lowpass,
                filter_freq: Some(7000.0),
                gain: 0.03,
                attack: 0.004,
                decay: 0.22,
                release: 0.32,
                delay,
                pos,
                wet_send: 0.85,
                pitch_jitter: 0.01,
                ..Default::default()
            });
        }
    }

    pub fn play_fanfare(&self) {
        for (i, fq) in [523.25, 659.25, 783.99, 987.77, 1046.5]
            .into_iter()
            .enumerate()
        {
            self.trigger_voice(VoiceSpec {
                source: SoundSource::Triangle,
                freq: fq,
                filter_type: BiquadFilterType::Lowpass,
                filter_freq: Some(2600.0),
                gain: 0.065,
                attack: 0.045,
                decay: 0.9,
                release: 1.3,
                delay: (i as f64) * 0.11,
                wet_send: 0.85,
                pitch_jitter: 0.008,
                ..Default::default()
            });
        }
    }

    pub fn play_impact(&self, intensity: f64) {
        let k = intensity.clamp(0.2, 1.2);
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Brown,
            filter_type: BiquadFilterType::Lowpass,
            filter_freq: Some(85.0),
            gain: 0.22 * k,
            attack: 0.004,
            decay: 0.16,
            release: 0.22,
            wet_send: 0.35,
            ..Default::default()
        });
        self.trigger_voice(VoiceSpec {
            source: SoundSource::Sine,
            freq: 920.0 + rand01() * 240.0,
            filter_type: BiquadFilterType::Lowpass,
            filter_freq: Some(2600.0),
            gain: 0.038 * k,
            attack: 0.002,
            decay: 0.25,
            release: 0.35,
            wet_send: 0.5,
            ..Default::default()
        });
    }

    pub fn play_distant_life(&self, ox: f64, oz: f64) {
        let a = rand01() * std::f64::consts::TAU;
        let at = Some([ox + a.cos() * 10.0, 1.2, oz + a.sin() * 10.0]);
        if rand01() < 0.65 {
            for i in 0..3 {
                self.trigger_voice(VoiceSpec {
                    source: SoundSource::Brown,
                    filter_type: BiquadFilterType::Lowpass,
                    filter_freq: Some(420.0),
                    gain: 0.035,
                    attack: 0.005,
                    decay: 0.05,
                    release: 0.04,
                    delay: (i as f64) * 0.56,
                    pos: at,
                    wet_send: 0.85,
                    ..Default::default()
                });
            }
        } else {
            self.trigger_voice(VoiceSpec {
                source: SoundSource::Triangle,
                freq: 360.0,
                sweep: Some(250.0),
                filter_type: BiquadFilterType::Bandpass,
                filter_freq: Some(480.0),
                q: 5.0,
                gain: 0.024,
                attack: 0.03,
                decay: 0.16,
                release: 0.18,
                pos: at,
                wet_send: 0.85,
                ..Default::default()
            });
        }
    }
}
