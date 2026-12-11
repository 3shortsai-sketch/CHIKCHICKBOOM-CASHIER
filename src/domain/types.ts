// Money is whole pesos everywhere (the menu has no centavos).

export type Category = 'bowls' | 'fries' | 'drinks' | 'cookies' | 'combos' | 'addons';

export type MenuItem = {
  id: string;
  /** The one name shown everywhere: cashier, kitchen, customer monitor, reports. */
  name: string;
  category: Exclude<Category, 'combos'>;
  price: number;
  /** Ingredient + packaging cost per piece. */
  unitCost: number;
  /** Stock loaded at the start of each business day. */
  startStock: number;
  /** Bowls pick a free side; fries pick a free dip; slushies are combo drinks. */
  kind?: 'bowl' | 'fries' | 'slushie' | 'water' | 'cookie' | 'extraSide' | 'extraSauce' | 'extraRice';
  /** Regular fries come with a free dip; the combos use them. */
  regular?: boolean;
  active: boolean;
  /** One line for customers on the monitor menu. */
  description?: string;
  /** Allergens the item contains (see ALLERGENS). Empty = none recorded. */
  allergens?: string[];
  /** Allergens that may be present (brand ingredients vary: "check the label"). */
  mayContain?: string[];
  /** Photo file in public/, e.g. "menu/alaking.webp". */
  photo?: string;
};

/** Common food allergens the booth can tag an item with. */
export const ALLERGENS = ['Egg', 'Milk', 'Wheat', 'Soy', 'Sesame', 'Shellfish', 'Fish', 'Peanut', 'Tree nut', 'Pork'] as const;

export type AllergenTags = { contains?: string[]; may?: string[] };

export type Combo = {
  id: 'comboA' | 'comboB';
  name: string;
  /** Photo file in public/, e.g. "menu/comboA.webp". */
  photo?: string;
  price: number;
  /** Item kinds, in the order the picker asks for them. */
  parts: ('bowl' | 'fries' | 'slushie' | 'cookie')[];
  active: boolean;
};

/** Choices made for one bowl or one fries. */
export type Choices = {
  side?: string;
  extraSides?: string[];
  extraSauce?: number;
  /** Extra cups of rice on a bowl (paid). */
  extraRice?: number;
  dip?: string;
  /** Mango Shake / Watermelon Juice: more fresh fruit on top (default), or fries (80 g). */
  topping?: 'fruit' | 'fries';
};

export type ComboPart = Choices & { itemId: string };

export type LineFree =
  | { reason: 'prize'; prize: PrizeId }
  | { reason: 'reward'; stampsAt: number };

export type OrderLine = {
  id: string;
  /** For combos this is the combo id. */
  itemId: string;
  name: string;
  qty: number;
  /** Price of one, before extras. 0 for free items. */
  unitPrice: number;
  choices?: Choices;
  combo?: { comboId: Combo['id']; parts: ComboPart[] };
  notes?: string;
  free?: LineFree;
  /** Added after payment (wheel prizes). Kitchen highlights these. */
  addedAfterPay?: boolean;
  // Snapshots taken when the order is paid, so changing prices or unit costs
  // in Setup later does not rewrite this order. Old lines may not have them.
  /** Price of one extra side when this was sold. */
  extraSidePrice?: number;
  /** Price of one extra sauce when this was sold. */
  extraSaucePrice?: number;
  /** Price of one extra rice when this was sold. */
  extraRicePrice?: number;
  /** Ingredient cost of one unit of the line (item or all combo parts, plus extras) when sold. */
  costEach?: number;
};

export type PrizeId =
  | 'freeMeal'
  | 'freeCookie'
  | 'freeWater'
  | 'freeSauce'
  | 'doubleStamp'
  | 'tenOff'
  | 'voucher'
  /** ₱15 off a combo on the next order, today or the next selling day. */
  | 'comboVoucher'
  | 'tryAgain';

export type WheelSlot = { prize: PrizeId; label: string; slots: number };

export type SpinResult = {
  /** Which item (line id + unit index; a combo has 3 units per combo) this spin belongs to. */
  lineId: string;
  unit: number;
  prize: PrizeId;
  /** Cash handed back to the customer for this prize. */
  refund: number;
  /** Set when the prize was a percentage off instead (Free meal on a combo, or a second Free meal). */
  pct?: number;
  voucherCode?: string;
  /** Line added to the order for free items. */
  addedLineId?: string;
  via: 'physical' | 'digital';
  at: number;
};

export type PaymentMethod = 'cash' | 'gcash' | 'maya';

export type Payment = {
  method: PaymentMethod;
  /** Amount due after vouchers and rewards. */
  due: number;
  tendered: number;
  change: number;
  reference?: string;
};

export type KitchenStatus = 'new' | 'cooking' | 'ready' | 'claimed';

export type Refund = { amount: number; reason: string; at: number; by: string };

export type Order = {
  id: string;
  dayId: string;
  mode: DataMode;
  /** "A-001" */
  number: string;
  seq: number;
  createdAt: number;
  cashier: string;
  lines: OrderLine[];
  subtotal: number;
  voucher?: { code: string; amount: number };
  cardId?: string;
  /** First name, shown to the kitchen and called out when ready. Old orders may not have one. */
  customerName?: string;
  /** A note for the kitchen about the whole order, e.g. "teacher, please hurry". */
  note?: string;
  /** When the customer gets it (Recess, Lunch, Dismissal) and, for a delivery, where. Old orders have none. */
  pickup?: import('./pickup').Pickup;
  /**
   * Items the kitchen has ticked as done (see domain/kitchen.ts for the keys).
   * Added one at a time, so two tablets ticking at once both keep their tick.
   */
  done?: string[];
  /** Stamps this order adds to the card (1 + double-stamp prizes). */
  stampsEarned: number;
  /** Reward thresholds redeemed in this order, e.g. [5]. */
  rewardsRedeemed: number[];
  payment: Payment;
  spins: SpinResult[];
  /** Number of spins this order earned. */
  spinsEarned: number;
  // Kitchen-owned fields (written only by the kitchen / serving flow).
  status: KitchenStatus;
  cookingAt?: number;
  readyAt?: number;
  claimedAt?: number;
  // Manager actions.
  voided?: { reason: string; at: number; by: string };
  refunds?: Refund[];
};

export type DataMode = 'demo' | 'live';

/** A manual change to a card's stamps (paper-card stamps, a missed stamp, a correction). */
export type StampAdjustment = { delta: number; reason: string; at: number; by: string };

/** A loyalty card's owner. Stamps are counted from orders, plus any manual adjustments. */
export type Card = {
  /** Same as the number printed on the card, e.g. "CCB-037". */
  number: string;
  mode: DataMode;
  name: string;
  createdAt: number;
  updatedAt: number;
  by: string;
  /** Manual stamp changes, oldest first. A card can exist with no name, just to hold these. */
  adjustments?: StampAdjustment[];
};

export type StockCount = { qty: number; at: number; by: string };

/** Raw ingredient or supply the kitchen tracks (chicken in kg, cups in pcs...). */
export type Ingredient = {
  id: string;
  name: string;
  unit: string;
  /** Warn when on hand drops to this or below. 0 = no warning. */
  low: number;
  /** Optional: how much one of each menu item uses, e.g. { 'bowl-alaking': 0.15 }. */
  uses?: Record<string, number>;
  /** Last count by the kitchen. */
  count?: StockCount;
  /** Removed since the count (spoiled, dropped...), as positive amounts. */
  removed?: { qty: number; reason: string; at: number; by: string }[];
};

/**
 * Cash taken out of or put into the drawer that is not a sale: a drop to the
 * safe, extra change added, or something bought with drawer cash (ice, LPG).
 */
export type CashMove = {
  id: string;
  dayId: string;
  mode: DataMode;
  /** drop = taken out to the safe; add = change put in; expense = paid out for something. */
  type: 'drop' | 'add' | 'expense';
  /** Whole pesos, always positive. */
  amount: number;
  note: string;
  by: string;
  at: number;
  /** A mistaken entry is cancelled, never deleted, so the history stays complete. */
  cancelled?: { at: number; by: string; reason: string };
};

/** A spin winner added by hand (manager PIN), shown under "Recent winners" on the monitor. No money or stock changes. */
export type ManualWin = { id: string; name: string; prize: PrizeId; at: number; by: string };

export type WasteEntry = { id: string; itemId: string; qty: number; reason: string; at: number; by: string };

export type BusinessDay = {
  id: string;
  mode: DataMode;
  date: string; // YYYY-MM-DD the day was opened
  openedAt: number;
  openedBy: string;
  openingFloat: number;
  stockStart: Record<string, number>;
  soldOut: Record<string, boolean>;
  /**
   * Physical counts by the kitchen ("we have 30 cookies"). From that moment
   * the item's stock counts down from this number instead of the opening stock.
   */
  stockCounts?: Record<string, StockCount>;
  /** Dropped, spoiled or mistake items: out of stock and counted as cost. */
  waste?: WasteEntry[];
  /** Winners added by hand for the monitor. */
  manualWins?: ManualWin[];
  closedAt?: number;
  countedCash?: number;
  closedBy?: string;
};

export type Reward = { at: number; label: string; category: 'fries' | 'bowls'; itemId?: string };

export type Settings = {
  menu: MenuItem[];
  combos: Combo[];
  sides: string[];
  dips: string[];
  /** Allergens of each free side and dip, since customers pick them. */
  sideAllergens: Record<string, AllergenTags>;
  dipAllergens: Record<string, AllergenTags>;
  /** Bumped when the built-in menu changes, so devices with an old saved menu get the new one. */
  menuVersion: number;
  extraSidePrice: number;
  extraSaucePrice: number;
  /** Price of one extra rice on a bowl. */
  extraRicePrice: number;
  wheel: { paused: boolean; slots: WheelSlot[] };
  loyalty: { prefix: string; first: number; last: number; cardSize: number; rewards: Reward[]; rewardOrderEarnsStamp: boolean };
  /** lastDayPrize: what a "voucher" spin gives on the last selling day (no tomorrow to use it). */
  voucher: { amount: number; minOrder: number; validDays: number; /** ₱ off a combo for the 'comboVoucher' prize. */ comboAmount?: number; lastDayPrize: PrizeId };
  /** The days the booth sells (YYYY-MM-DD, sorted). A voucher starts on the next one. */
  sellingDays: string[];
  dailyGoal: number;
  /** Which e-wallets the booth accepts. The GCash number is typed in Setup, not stored in code. */
  payments: { gcash: boolean; maya: boolean; gcashNumber: string };
  /** Prize cost as % of the day's sales: warn, then tell the cashier to pause the wheel. */
  promoLimits: { warnPct: number; pausePct: number; minSales: number; /** No warnings at the cashier (the dashboard still shows the %). */ off?: boolean };
  /** Passcode for team members to see profits on the cashier. */
  teamPin: string;
  /** Monitor shows "Only N left!" at or below this many. */
  lowStockAlert: number;
  /** Wait estimate before the kitchen has finished any orders today (minutes). */
  defaultWaitMinutes: number;
  ingredients: Ingredient[];
  cashiers: string[];
  managerPin: string;
  adminPin: string;
  mode: DataMode;
  /** Minutes a "ready" number stays on the monitor before it drops off on its own. */
  servingClearMinutes: number;
  /**
   * What "Start fresh" cleared, so a device that was offline at the time
   * cannot bring it back: the business days removed (their orders and cash
   * entries go with them) and, per data mode, the time before which loyalty
   * card records were removed.
   */
  wiped?: { days: string[]; cardsBefore: Partial<Record<DataMode, number>> };
  /** Clock time of each school break, "HH:MM" (shown with the pickup time). Optional. */
  pickupTimes?: Partial<Record<import('./pickup').PickupSlot, string>>;
  /** Minutes after which a kitchen card turns red. */
  kitchenLateMinutes: number;
  /** The booth's own count of what sold each bazaar day, pasted in on the Dashboard. */
  headcount?: Headcount;
  updatedAt: number;
};

/** One product line of the headcount: units sold per day, at one price. */
export type HeadcountRow = {
  /** The name as it was written in the pasted table. */
  name: string;
  /** The menu item or combo it was matched to (undefined: not on the menu). */
  itemId?: string;
  /** Name on today's menu, when matched. */
  menuName?: string;
  /** Price of one, in pesos. 0 for a free wheel prize or a name not on the menu. */
  price: number;
  /** Units sold on each day, in the same order as Headcount.days. */
  units: number[];
  /** A free wheel prize: counted as units, not as sales. */
  free?: boolean;
  /** Sales in pesos per day as the booth recorded them (same order as days); used instead of units × price. */
  salesByDay?: number[];
};

/** A money line of the booth's record that is not a product (extras added, discounts taken off), per day. */
export type HeadcountLine = { label: string; amounts: number[] };

/** The booth's own count of units sold per product per day. */
export type Headcount = {
  /** Column names as written in the table, e.g. "Nov 23". */
  days: string[];
  rows: HeadcountRow[];
  /** Real revenue per day, typed in by the booth (null = not typed). */
  revenue?: (number | null)[];
  /** Money added to gross sales that is not a product line, e.g. "Extra sides and sauces (Nov 23)". */
  extras?: HeadcountLine[];
  /** Money taken off gross sales to get net sales, e.g. "Less: discounts and wheel paybacks". */
  deductions?: HeadcountLine[];
  savedAt: number;
  by: string;
};
