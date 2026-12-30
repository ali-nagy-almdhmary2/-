export interface EngineOption {
  id: string;
  name: string;
  verdict: string;
  recommended: boolean;
  networkStack: string;
  apkSize: string;
  physics3d: string;
  hotspotZapyaFit: string;
  pros: string[];
  cons: string[];
}

export const ENGINE_OPTIONS: EngineOption[] = [
  {
    id: 'godot',
    name: 'Godot 4 (الاختيار الأول الموصى به)',
    verdict: 'الأخف والأسرع للعب المحلي بدون إنترنت (LAN / Hotspot / Zapya)',
    recommended: true,
    networkStack: 'ENetMultiplayerPeer (UDP/TCP) + PacketPeerUDP',
    apkSize: '25 – 38 MB (مثالي للنقل عبر Zapya)',
    physics3d: 'محرك 2.5D/3D متكامل مع ظلال واقعية وتصادم أحجار دقيق',
    hotspotZapyaFit: 'ممتاز — لا يحتاج أي خوادم خارجية أو خدمات Google Play',
    pros: [
      'حجم التطبيق صغير جداً يسهل مشاركته عبر Zapya أو SHAREit بين الأصدقاء.',
      'مكتبة ENet المدمجة توفر زمن استجابة أقل من 15ms داخل شبكة Hotspot المحلية.',
      'مفتوح المصدر بالكامل بدون رسوم ترخيص أو متطلبات اتصال سحابي.',
    ],
    cons: [
      'يتطلب إضافة ملحق بسيط (Plugin) للتحكم في mDNS على iOS مقارنة بـ UDP Broadcast المباشر.',
    ],
  },
  {
    id: 'unity',
    name: 'Unity + Mirror / Netcode for GameObjects',
    verdict: 'الأقوى للرسومات ثلاثية الأبعاد الواقعية جداً (3D PBR)',
    recommended: false,
    networkStack: 'Mirror KCP Transport (UDP) + NetworkDiscovery',
    apkSize: '55 – 95 MB',
    physics3d: 'فيزياء PhysX واقعية ومواد PBR عاجية وخشبية سينمائية',
    hotspotZapyaFit: 'جيد جداً مع Mirror (تجنب Unity Relay لأنه يحتاج إنترنت)',
    pros: [
      'مكوّن NetworkDiscovery في Mirror يكتشف الغرف تلقائياً عبر UDP Broadcast.',
      'سهولة إنشاء إضاءة مقهى عربي واقعية وظلال ناعمة للأحجار.',
    ],
    cons: [
      'حجم APK أكبر ويستهلك بطارية أكثر على الهواتف الاقتصادية.',
      'يحتاج تعطيل خدمات Unity Gaming Services حتى يعمل Offline بنسبة 100%.',
    ],
  },
  {
    id: 'flutter',
    name: 'Flutter + RawDatagramSocket / WebSocket',
    verdict: 'مناسب لواجهة عربية فائقة السلاسة وألعاب 2D/2.5D',
    recommended: false,
    networkStack: 'dart:io (RawDatagramSocket + HttpServer WebSocket)',
    apkSize: '20 – 32 MB',
    physics3d: 'ممتاز لـ 2.5D (مع Flame)، أضعف للـ 3D الكامل',
    hotspotZapyaFit: 'ممتاز جداً — يتيح تشغيل خادم WebSocket محلي داخل الهاتف المضيف مباشرة',
    pros: [
      'أفضل دعم طبيعي للخطوط العربية (RTL) والرسوم المتحركة السريعة.',
      'سهولة توليد ومسح رمز QR مدمج داخل نفس الإطار.',
    ],
    cons: [
      'الفيزياء الواقعية ثلاثية الأبعاد تحتاج مجهوداً أكبر مقارنة بـ Godot أو Unity.',
    ],
  },
];

export interface CodeSnippetTab {
  id: 'udp' | 'server' | 'dealing' | 'protocol';
  label: string;
  language: string;
  description: string;
  code: string;
}

export const CODE_SNIPPETS: CodeSnippetTab[] = [
  {
    id: 'udp',
    label: 'اكتشاف LAN (UDP Broadcast)',
    language: 'C# (Unity) / GDScript (Godot)',
    description:
      'يبث الهاتف المضيف حزمة UDP كل ثانية على المنفذ 45454 تتضمن اسم الغرفة وعنوان IP وعدد المقاعد المتاحة، وتلتقطها الهواتف الأخرى تلقائياً داخل Hotspot أو Zapya دون الحاجة لإنترنت.',
    code: `// === Godot 4 (GDScript) - Host Broadcaster ===
extends Node

const DISCOVERY_PORT := 45454
const GAME_PORT := 7777
var udp := PacketPeerUDP.new()
var timer := 0.0

func start_broadcast(room_name: String, max_players: int, joined: int, mode: String):
    udp.set_broadcast_enabled(true)
    udp.set_dest_address("255.255.255.255", DISCOVERY_PORT)
    var payload := JSON.stringify({
        "app": "domino_al_qahwa",
        "room": room_name,
        "port": GAME_PORT,
        "max": max_players,   # 2 أو 4 لاعبين
        "joined": joined,
        "mode": mode,         # "1v1" | "4_solo" | "4_teams"
        "ts": Time.get_ticks_msec()
    })
    udp.put_packet(payload.to_utf8_buffer())

# على جهاز العميل (Join Room):
func start_listening():
    var listener := PacketPeerUDP.new()
    listener.bind(DISCOVERY_PORT, "0.0.0.0")
    # عند استقبال حزمة: نستخرج sender_ip عبر listener.get_packet_ip()
    # ونعرض الغرفة في القائمة أو نسمح بالمسح السريع لـ QR Code`,
  },
  {
    id: 'server',
    label: 'خادم المضيف المعتمد (Host-Authoritative)',
    language: 'TypeScript (WebSocket / TCP)',
    description:
      'الهاتف المضيف يعمل كخادم موثوق يحمي اللعبة من الغش ويوحّد حالة الطاولة، ويعوض أي لاعب ينقطع اتصاله تلقائياً بذكاء اصطناعي (AI Bot) دون إيقاف الجولة.',
    code: `// بروتوكول الرسائل عبر WebSocket أو ENet على المنفذ 7777
type ClientMessage =
  | { type: "JOIN"; playerName: string; reconnectToken?: string }
  | { type: "PLAY_TILE"; tileId: string; end: "left" | "right" }
  | { type: "DRAW_BONEYARD" }
  | { type: "PASS_TURN" }
  | { type: "REACTION"; payload: string };

class LocalHostServer {
  private clients = new Map<number, WebSocket>();
  private heartbeatMs = new Map<number, number>();
  private disconnectTimeout = 10_000; // 10 ثوانٍ قبل تحويل المقعد لبوت

  handlePlayerDisconnect(seatId: number) {
    // 1. الإبقاء على رمز إعادة الاتصال reconnectToken
    // 2. إذا لم يعد اللاعب خلال 10 ثوانٍ:
    setTimeout(() => {
      if (!this.clients.has(seatId)) {
        this.gameState.players[seatId].isBot = true;
        this.gameState.players[seatId].connected = false;
        this.broadcast({ type: "BOT_TAKEOVER", seatId });
        this.maybeTriggerBotTurn();
      }
    }, this.disconnectTimeout);
  }

  // إرسال حالة خاصة لكل لاعب (إخفاء أحجار الخصوم تماماً لمنع الغش!)
  broadcastState() {
    for (const [seatId, ws] of this.clients.entries()) {
      const sanitized = {
        ...this.gameState,
        players: this.gameState.players.map((p) =>
          p.id === seatId ? p : { ...p, hand: [], handCount: p.hand.length }
        ),
        boneyardCount: this.gameState.boneyard.length,
        boneyard: undefined,
      };
      ws.send(JSON.stringify({ type: "STATE_SYNC", data: sanitized }));
    }
  }
}`,
  },
  {
    id: 'dealing',
    label: 'التوزيع الذكي وقواعد 2 / 4 لاعبين',
    language: 'TypeScript (مطابق للمحرك الحي في اللعبة)',
    description:
      'هذا هو نفس المنطق الفعلي المستخدم داخل اللعبة الحالية: يولّد الـ 28 حجراً، يخلطها بـ Fisher-Yates، يوزّع 7 لكل لاعب مع بنك من 14 حجراً لوضع 2 لاعبين، أو يوزع الكل بلا بنك لوضع 4 لاعبين (فردي أو فرق 2 ضد 2).',
    code: `export function dealRound(playerCount: 2 | 4) {
  const deck: { id: string; a: number; b: number }[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      deck.push({ id: \`\${a}-\${b}\`, a, b });
    }
  }

  // خلط عشوائي عادل Fisher-Yates
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  // التكيّف التلقائي حسب عدد اللاعبين:
  // - 2 لاعبين: 7 × 2 = 14 موزع + 14 في البنك (Boneyard)
  // - 4 لاعبين: 7 × 4 = 28 موزع + 0 في البنك (بلوك مباشر)
  const hands = Array.from({ length: playerCount }, (_, p) =>
    deck.slice(p * 7, (p + 1) * 7)
  );
  const boneyard = deck.slice(playerCount * 7);

  // توزيع الفرق في وضع 4 لاعبين: الشريكان متقابلان
  // الجنوب (0) + الشمال (2) = الفريق 0
  // الشرق (1) + الغرب (3) = الفريق 1
  return { hands, boneyard };
}`,
  },
  {
    id: 'protocol',
    label: 'حمولة رمز QR وإعادة الاتصال',
    language: 'JSON Schema',
    description:
      'في بعض هواتف Android/iOS قد يمنع نظام التشغيل حزم UDP Broadcast في وضع Hotspot. لذلك يضمن رمز QR اتصالاً فورياً خلال أقل من ثانية واحدة بقراءة IP والمنفذ مباشرة.',
    code: `{
  "protocol": "domino-lan-v1",
  "hostIp": "192.168.43.1",
  "port": 7777,
  "roomCode": "4821",
  "playerCount": 4,
  "fourPlayerMode": "teams",
  "rule": "all_fives",
  "targetScore": 100,
  "fallbackIpRange": [
    "192.168.43.1",   // Android Hotspot الافتراضي
    "172.20.10.1",    // iPhone Personal Hotspot
    "192.168.49.1"    // Wi-Fi Direct / Zapya Group Owner
  ]
}`,
  },
];
