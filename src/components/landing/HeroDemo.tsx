"use client";

import { useMemo, useSyncExternalStore } from "react";
import qrcode from "qrcode-generator";
import { ArrowUp, Headphones, Quote } from "lucide-react";
import { Bar, Button, Collapse, Expand, Field, Icon, Meter, Phone, Stage, States, Stream, Tabs, type Act } from "@/components/stageshow";
import type { Lang } from "@/lib/i18n/locales";
import { HERO_DEMO_COPY, HERO_DEMO_PHOTO } from "./hero-demo-copy";
import "./hero-demo.css";

// Landing-page hero: the visitor's whole path on one phone, about 14 s a loop.
//   1. The camera frames the exhibit's Kazakh-styled QR label; the code locks and a link pill appears.
//   2. The pill is tapped and grows into the exhibit card as one object (Expand launch).
//   3. "Тыңдау" on the photo is tapped: the chip turns to "Кідірту" and the docked player runs.
//   4. A question typed into the guide bar; the answer streams in, a verbatim sentence of the
//      museum's text, and the "Дереккөз" chip marks it as quoted. The payoff holds.
//   Reset: a swipe along the home indicator switches back to the camera (iOS's app switch), so
//   the loop returns to its first frame through a gesture, never by playing the opening backwards.
//
// Gold copied: stageshow examples/phone-touch (phone pinned a gutter from one edge, card-to-screen
// open, touch cursor) with the ai-chat answer (Stream, sources last). The phone runs off the top
// rather than the bottom, because the story ends at the docked player and the guide bar.
//
// Photo: Petar Milošević, CC BY-SA 3.0 (see HERO_DEMO_PHOTO for the source page).

type S = {
  locked: boolean;
  pill: boolean;
  open: boolean;
  playing: boolean;
  progress: number;
  focus: boolean;
  draft: string;
  asked: boolean;
  words: number;
  sourced: boolean;
  pull: number;
  switched: boolean;
};

const INITIAL: S = {
  locked: false,
  pill: false,
  open: false,
  playing: false,
  progress: 0,
  focus: false,
  draft: "",
  asked: false,
  words: 0,
  sourced: false,
  pull: 0,
  switched: false,
};

// Where the finger rests between taps (stage px); the touch style shows nothing there
const REST = { wide: { x: 400, y: 300 }, compact: { x: 330, y: 280 } };
const EXHIBIT_PATH = "/e/yasawi-mausoleum";
// Placeholder widths of the story's lines (the words are not the subject)
const STORY_LINES = [94, 88, 96, 61, 0, 92, 97, 84, 90, 58, 0, 95, 87, 93, 70];

const subscribeNothing = () => () => {};
const getOrigin = () => window.location.origin;
const getNoOrigin = () => null;
const getMounted = () => true;
const getNotMounted = () => false;

export function HeroDemo({ lang }: { lang: Lang }) {
  const copy = HERO_DEMO_COPY[lang];
  const words = copy.answer.split(" ").length;
  // The demo's QR really opens the card on this site. The origin is only known in the browser,
  // so the server renders the label without modules and they fade in after hydration.
  const origin = useSyncExternalStore(subscribeNothing, getOrigin, getNoOrigin);
  const qrUrl = origin ? `${origin}${EXHIBIT_PATH}?lang=${lang}` : null;
  // The stage measures its container and the scene before it can draw, so it renders in the
  // browser only; the server sends the ground at the same size, so nothing shifts
  const mounted = useSyncExternalStore(subscribeNothing, getMounted, getNotMounted);

  const script = useMemo(
    () => async (a: Act<S>) => {
      // The camera has just come back (or the page just showed it): the code locks quickly
      await a.wait(250);
      a.mark("lock");
      a.put({ locked: true });
      await a.wait(450);
      a.put({ pill: true });
      await a.wait(900);
      a.mark("open");
      await a.click("pill");
      a.put({ open: true });
      await a.wait(1100);
      a.mark("listen");
      await a.click("listen");
      a.put({ playing: true, progress: 0.38 });
      await a.wait(1100);
      a.mark("ask");
      await a.click({ at: "ask", x: 0.3, y: 0.5 });
      a.put({ focus: true });
      await a.wait(200);
      await a.type("draft", copy.question, { interval: 45 });
      await a.wait(300);
      await a.click("send");
      a.put({ asked: true, draft: "", focus: false });
      await a.wait(650);
      a.mark("stream");
      for (let i = 1; i <= words; i++) {
        a.put({ words: i });
        await a.wait(55);
      }
      await a.wait(300);
      a.mark("source");
      a.put({ sourced: true });
      await a.wait(2200);
      a.mark("switch");
      await a.move({ at: "home", x: 0.15, y: 0.5 });
      await a.drag({ at: "home", x: 0.55, y: 0.5 }, (_at, _from, t) => a.put({ pull: t }), { duration: 240 });
      a.put({ switched: true });
      await a.wait(520);
      // The card is off screen now: put it back closed, unseen, and the camera stays
      await a.snap(INITIAL);
      await a.move(a.layout === "compact" ? REST.compact : REST.wide, { duration: 300 });
    },
    [copy.question, words],
  );

  if (!mounted)
    return (
      <div className="hd-shell">
        <div className="hd-placeholder" aria-hidden />
      </div>
    );

  return (
    <div className="hd-shell">
    <Stage<S>
      width={440}
      height={560}
      compact={{ below: 440, width: 358, height: 520 }}
      initial={INITIAL}
      poster={{ ...INITIAL, locked: true, pill: true, open: true, playing: true, progress: 0.32, asked: true, words, sourced: true }}
      script={script}
      cursor={{ at: REST, style: "touch" }}
      className="hd"
      tokens={{ "--ss-font": "var(--font-inter), system-ui, sans-serif" }}
    >
      {(s, rect, layout) => {
        const camera = !s.open || s.switched;
        const swiping = s.pull > 0 || s.switched;
        return (
          <>
            <div className="hd-glow" />
            <Phone width={layout === "compact" ? 326 : 340} frame="silver" dark={camera} className="hd-phone">
              {/* 1. The camera, framing the label beside the exhibit */}
              <div
                className="hd-camera"
                data-swiping={swiping || undefined}
                data-switched={s.switched || undefined}
                style={{ ["--pull" as string]: s.pull }}
              >
                <div className="hd-label">
                  <span className="hd-label__band" />
                  <span className="hd-label__title">{copy.title}</span>
                  <span className="hd-label__qr">
                    <QrCode url={qrUrl} />
                    <span className="hd-brackets" data-on={s.locked || undefined} />
                  </span>
                  <Bar w={132} h={6} r={3} className="hd-label__cta" />
                  <span className="hd-label__band hd-label__band--foot" />
                </div>
                {/* The pill's footprint, measured; its face is drawn by Expand below */}
                <span className="hd-pill hd-pill--slot" data-target="pill" aria-hidden>
                  <PillFace title={copy.title} />
                </span>
              </div>

              {/* 2. The card, the same object as the pill */}
              <div
                className="hd-app"
                data-swiping={swiping || undefined}
                data-switched={s.switched || undefined}
                style={{ ["--pull" as string]: s.pull }}
              >
                <Expand
                  className="hd-expand"
                  open={s.open}
                  from={rect("pill")}
                  radius={22}
                  face={
                    <span className="hd-pill" data-show={s.pill || undefined}>
                      <PillFace title={copy.title} />
                    </span>
                  }
                >
                  <div className="hd-card">
                    <div className="hd-hero" data-crop>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={HERO_DEMO_PHOTO.src} alt="" className="hd-hero__img" />
                      <div className="hd-hero__shade" />
                      <div className="hd-hero__text">
                        <Button
                          className="hd-listen"
                          data-target="listen"
                          size="small"
                          icon={<Headphones size={12} strokeWidth={2.2} absoluteStrokeWidth aria-hidden />}
                        >
                          {s.playing ? copy.pause : copy.listen}
                        </Button>
                        <span className="hd-title">{copy.title}</span>
                        <span className="hd-era">{copy.era}</span>
                      </div>
                    </div>
                    <div className="hd-sheet">
                      <Tabs className="hd-tabs" items={copy.tabs} value={0} />
                      {/* The story runs on under the dock, as the page scrolls behind it */}
                      <div className="hd-story">
                        {STORY_LINES.map((w, i) =>
                          w ? <Bar key={i} w={`${w}%`} h={7} r={3} tone={2} /> : <span key={i} className="hd-story__break" />,
                        )}
                      </div>
                    </div>

                    {/* 4. The guide's answer, over the story, above the dock */}
                    <div className="hd-answer" data-on={s.asked || undefined}>
                      <span className="hd-answer__q">{copy.question}</span>
                      {/* The answer opens its room as it starts streaming, so the card never shows a blank */}
                      <Collapse open={s.words > 0} className="hd-answer__room">
                      <div className="hd-answer__a" data-quoted={s.sourced || undefined}>
                        <span className="hd-answer__rule" />
                        <Stream className="hd-answer__stream" text={copy.answer} count={s.words} />
                        <span className="hd-source" data-on={s.sourced || undefined}>
                          <Quote size={12} strokeWidth={2.2} absoluteStrokeWidth aria-hidden />
                          {copy.source}
                        </span>
                      </div>
                      </Collapse>
                    </div>

                    {/* 3. The docked mini player and the guide bar */}
                    <div className="hd-dock">
                      <div className="hd-player">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={HERO_DEMO_PHOTO.src} alt="" className="hd-player__thumb" />
                        <span className="hd-player__text">
                          <span className="hd-player__eyebrow">{copy.tabs[0]}</span>
                          <span className="hd-player__title">{copy.title}</span>
                          <Meter value={s.progress} className="hd-player__meter" data-playing={s.playing || undefined} />
                        </span>
                        <span className="hd-player__play">
                          <States
                            value={s.playing ? "pause" : "play"}
                            states={{
                              play: <Icon name="play" filled size={18} />,
                              pause: <Icon name="pause" filled size={18} />,
                            }}
                          />
                        </span>
                      </div>
                      <Field
                        className="hd-ask"
                        value={s.draft}
                        placeholder={copy.ask}
                        focused={s.focus}
                        box={{ "data-target": "ask" }}
                        trailing={
                          <span className="hd-send" data-target="send" data-ready={s.draft.length > 0 || undefined}>
                            <ArrowUp size={16} strokeWidth={2.4} absoluteStrokeWidth aria-hidden />
                          </span>
                        }
                      />
                    </div>
                  </div>
                </Expand>
              </div>
              <span className="hd-home" data-target="home" aria-hidden />
            </Phone>
          </>
        );
      }}
    </Stage>
    </div>
  );
}

function PillFace({ title }: { title: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={HERO_DEMO_PHOTO.src} alt="" className="hd-pill__thumb" />
      <span className="hd-pill__title">{title}</span>
    </>
  );
}

// Shanyrak (yurt crown) mark, as on the printed label (src/components/qr/KazakhQrLabel.tsx)
function Shanyrak({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r="48" fill="#ffffff" />
      <circle cx="50" cy="50" r="40" fill="none" stroke="#b8872a" strokeWidth="7" />
      <g fill="none" stroke="#1d3f72" strokeWidth="5" strokeLinecap="round">
        <path d="M36 13 Q26 50 36 87" />
        <path d="M50 10 V90" />
        <path d="M64 13 Q74 50 64 87" />
        <path d="M13 36 Q50 26 87 36" />
        <path d="M10 50 H90" />
        <path d="M13 64 Q50 74 87 64" />
      </g>
    </svg>
  );
}

/** The label's QR in its printed style: rounded lapis dots, turquoise eyes, the shanyrak in the middle. */
function QrCode({ url }: { url: string | null }) {
  const qr = useMemo(() => {
    if (!url) return null;
    const code = qrcode(0, "H");
    code.addData(url);
    code.make();
    return code;
  }, [url]);
  const n = qr?.getModuleCount() ?? 0;
  const logo = Math.round(n * 0.28) | 1;
  const lo = (n - logo) / 2;
  const inEye = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const dots: React.ReactNode[] = [];
  if (qr) {
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        if (inEye(r, c) || !qr.isDark(r, c)) continue;
        if (r >= lo - 0.5 && r < lo + logo + 0.5 && c >= lo - 0.5 && c < lo + logo + 0.5) continue;
        dots.push(<circle key={`${r}-${c}`} cx={c + 0.5} cy={r + 0.5} r={0.46} />);
      }
  }
  const eyes = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ];
  return (
    <svg className="hd-qr" data-ready={qr ? true : undefined} viewBox={`0 0 ${n || 1} ${n || 1}`} aria-hidden>
      {qr && (
        <>
          <g fill="#142c52">{dots}</g>
          {eyes.map(([x, y]) => (
            <g key={`${x}-${y}`}>
              <rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={2.2} fill="none" stroke="#12808a" strokeWidth={1} />
              <circle cx={x + 3.5} cy={y + 3.5} r={1.5} fill="#142c52" />
            </g>
          ))}
          <Shanyrak x={lo} y={lo} size={logo} />
        </>
      )}
    </svg>
  );
}
