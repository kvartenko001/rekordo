/**
 * What the warehouse assistant knows: categories of a detailing studio, the brands studios buy,
 * and their common products with the usual unit and size. Typing a brand in a category offers
 * these products, so adding stock takes a few taps. Works without the AI; the AI adds more when connected.
 */
export type Cat = "wash" | "coating" | "compound" | "pads" | "film" | "interior" | "towels" | "tools" | "other";
export const CATS: Cat[] = ["wash", "coating", "compound", "pads", "film", "interior", "towels", "tools", "other"];

/** Old free-text categories ("Ceramic", "PPF", "Wash"…) mapped onto the list. */
export function catOf(raw?: string | null): Cat {
  const s = (raw ?? "").toLowerCase();
  if ((CATS as string[]).includes(s)) return s as Cat;
  if (/ceram|coat|керам|покрыт|sealant|силант|wax|воск/.test(s)) return "coating";
  if (/ppf|film|wrap|tint|плён|плен|тонир/.test(s)) return "film";
  if (/compound|polish|паст|полир/.test(s)) return "compound";
  if (/pad|пэд|круг/.test(s)) return "pads";
  if (/interior|салон|leather|кож|textile/.test(s)) return "interior";
  if (/towel|microf|микроф|cloth|салфет|consum|расход/.test(s)) return "towels";
  if (/tool|machine|инстр|машинк/.test(s)) return "tools";
  if (/wash|shampoo|foam|шамп|пена|мойк|chem|хими|clean/.test(s)) return "wash";
  return "other";
}

export interface Product { name: string; cat: Cat; unit: string; volume?: string }
type Brand = { brand: string; products: Product[] };

const p = (cat: Cat, unit: string, list: string, volume?: string): Product[] =>
  list.split("|").map((name) => ({ name: name.trim(), cat, unit, volume }));

export const CATALOG: Brand[] = [
  { brand: "Gyeon", products: [
    ...p("coating", "bottle", "Q² One EVO|Q² Mohs EVO|Q² Pure EVO|Q² Syncro EVO|Q² Flexible EVO|Q² Rim EVO|Q² View EVO|Q² Trim EVO|Q² Leather Shield EVO|Q² Fabric Coat EVO", "50 ml"),
    ...p("coating", "bottle", "Q²M Wetcoat|Q²M Cure|Q²M CureV2|Q²M Silk Dryer|Q²M Preserve|Q²M Prep", "500 ml"),
    ...p("wash", "bottle", "Q²M Bathe|Q²M Bathe+|Q²M Foam|Q²M Prewash|Q²M Iron|Q²M TarRemover|Q²M WheelCleaner|Q²M Clay", "1 l"),
    ...p("compound", "bottle", "Q²M Compound+|Q²M Polish|Q²M Polish+", "250 ml"),
    ...p("towels", "pcs", "Q²M SoftWipe EVO|Q²M SilkDryer EVO|Q²M BaldWipe EVO|Q²M Suede EVO"),
    ...p("interior", "bottle", "Q²M LeatherCleaner Strong|Q²M LeatherCoat|Q²M InteriorDetailer|Q²M FabricCleaner", "500 ml"),
  ] },
  { brand: "CarPro", products: [
    ...p("coating", "bottle", "CQuartz UK 3.0|CQuartz Finest Reserve|CQuartz Professional|CQuartz DLUX|Reload 2.0|Ech2O|HydrO2|Spotless 2.0", "50 ml"),
    ...p("wash", "bottle", "Reset|Iron X|Lift 2.0|Tar X|Descale|Eraser", "1 l"),
    ...p("compound", "bottle", "ClearCut Compound|Reflect Polish|Essence Plus", "250 ml"),
    ...p("towels", "pcs", "BOA 1200|DHydrate|Plush Edgeless|Suede 10-pack"),
  ] },
  { brand: "Koch-Chemie", products: [
    ...p("wash", "canister", "Gentle Snow Foam (Gsf)|Green Star|Nano Magic Shampoo|Allround Surface Cleaner|Reactive Wheel Cleaner|Magic Wheel Cleaner|Fresh Up Spray|Insect & Dirt Remover", "1 l"),
    ...p("compound", "bottle", "Heavy Cut H9.01|One Cut & Finish P6.01|Micro Cut & Finish M3.02|Fine Cut F6.01|Polish & Sealing P6.01 PS", "250 ml"),
    ...p("interior", "bottle", "Leather Star|Pol Star|Plast Star|Interior Cleaner|Multi Interior Cleaner", "1 l"),
    ...p("coating", "bottle", "Nano Magic Plus|1K-Nano|Protector Wax", "250 ml"),
  ] },
  { brand: "Rupes", products: [
    ...p("pads", "pcs", "BigFoot Coarse (blue) 150 mm|BigFoot Medium (yellow) 150 mm|BigFoot Fine (white) 150 mm|BigFoot Ultra Fine (white) 150 mm|BigFoot Coarse (blue) 80 mm|BigFoot Medium (yellow) 80 mm|BigFoot Fine (white) 80 mm|Wool Pad Coarse 150 mm|Microfiber Pad Medium 150 mm"),
    ...p("compound", "bottle", "D-A Coarse|D-A Fine|D-A Ultra Fine|Uno Protect|Keramik Coarse|Keramik Fine", "250 ml"),
    ...p("tools", "pcs", "LHR21 Mark III|LHR15 Mark III|LHR75E Mini|iBrid Nano|LK900E"),
  ] },
  { brand: "Menzerna", products: [
    ...p("compound", "bottle", "Heavy Cut Compound 400|Medium Cut Polish 2500|Super Finish 3800|One Step Polish 3in1|Power Lock Plus|Power Finish 3500|Ceramic Polish CPP", "250 ml"),
    ...p("pads", "pcs", "Heavy Cut Foam Pad 150 mm|Medium Cut Foam Pad 150 mm|Soft Cut Foam Pad 150 mm|Premium Wool Pad 130 mm"),
  ] },
  { brand: "Lake Country", products: p("pads", "pcs", "HDO Cutting (orange) 150 mm|HDO Polishing (blue) 150 mm|HDO Finishing (red) 150 mm|Rotary Microfiber 140 mm") },
  { brand: "Sonax", products: [
    ...p("compound", "bottle", "Profiline Cut Max|Profiline Perfect Finish|Profiline Ultimate Cut|Profiline Ex 04-06", "1 l"),
    ...p("coating", "bottle", "Profiline CC Evo|Profiline Ceramic Coating|BSD Brilliant Shine Detailer|Polymer Net Shield", "250 ml"),
    ...p("wash", "canister", "Profiline Actifoam Energy|Profiline Wheel Cleaner|Xtreme Wheel Cleaner|Profiline Glass Cleaner", "5 l"),
  ] },
  { brand: "Meguiar's", products: [
    ...p("compound", "bottle", "M105 Ultra-Cut|M205 Ultra Finishing Polish|M110 Ultra Pro Speed|D300 Microfiber Correction|D301 Microfiber Finishing Wax", "946 ml"),
    ...p("wash", "bottle", "Hyper Wash D110|Ultimate Snow Foam|Last Touch D155", "3.78 l"),
    ...p("pads", "pcs", "DA Microfiber Cutting 5\"|DA Microfiber Finishing 5\"|Soft Buff Foam Cutting 6\""),
  ] },
  { brand: "Gtechniq", products: [
    ...p("coating", "bottle", "Crystal Serum Ultra|Crystal Serum Light|EXOv5|C1 Crystal Lacquer|C2v4 Liquid Crystal|C5 Wheel Armour|G1 ClearVision|C4 Permanent Trim|I1 Smart Fabric", "30 ml"),
    ...p("wash", "bottle", "W4 Citrus Prewash|GWash|W6 Iron and General Fallout Remover|W7 Tar and Glue Remover", "1 l"),
  ] },
  { brand: "Ceramic Pro", products: p("coating", "bottle", "9H|Light|Top Coat|Rain|Wheel & Caliper|Plastic|Textile|Leather|Sport", "50 ml") },
  { brand: "Soft99", products: p("coating", "bottle", "Fusso Coat 12 Months|Glaco|Smooth Egg Liquid|Water Block", "200 ml") },
  { brand: "Labocosmetica", products: [
    ...p("wash", "bottle", "Semper|Purifica|Derma Cleaner|Primus|Revolution", "1 l"),
    ...p("coating", "bottle", "HPC|Ductile|Sidereus|Omnia|Revive", "50 ml"),
  ] },
  { brand: "XPEL", products: [
    ...p("film", "roll", "Ultimate Plus 152 cm|Ultimate Plus 76 cm|Stealth 152 cm|Ultimate Fusion|Prime XR Plus (tint)|Prime XR Black|Prime CS Black", "15 m"),
    ...p("coating", "bottle", "Fusion Plus Paint & PPF|Fusion Plus Wheel & Caliper|Fusion Plus Glass", "30 ml"),
    ...p("tools", "pcs", "Install Gel|Squeegee Set|Rapid Tack"),
  ] },
  { brand: "3M", products: [
    ...p("film", "roll", "Scotchgard Pro Series 150|Wrap Film 2080|Crystalline Window Film", "15 m"),
    ...p("compound", "bottle", "Perfect-It Fast Cut Plus|Perfect-It Ultrafina SE", "1 l"),
    ...p("towels", "pcs", "Perfect-It Polishing Cloth|Masking Tape 2090"),
  ] },
  { brand: "SunTek", products: p("film", "roll", "PPF Ultra|Reaction|CXP Window Film|Evolve", "15 m") },
  { brand: "Llumar", products: p("film", "roll", "Platinum PPF|CTX Window Film|IRX Window Film", "15 m") },
  { brand: "The Rag Company", products: p("towels", "pcs", "Eagle Edgeless 500|Gauntlet Drying Towel|Ultra Plush Edgeless|Pearl Ceramic Coating Towel|Waffle Weave Glass") },
  { brand: "Chemical Guys", products: [
    ...p("wash", "bottle", "Honeydew Snow Foam|Mr. Pink|Citrus Wash & Gloss|Diablo Wheel Cleaner|Decon Pro", "473 ml"),
    ...p("interior", "bottle", "Leather Cleaner|Leather Conditioner|Lightning Fast Carpet & Upholstery|InnerClean", "473 ml"),
  ] },
  { brand: "Kärcher", products: [
    ...p("tools", "pcs", "HD 6/15 C|Puzzi 10/1|SE 4002|NT 30/1 Tact"),
    ...p("wash", "canister", "RM 806 Active Foam|RM 838 Shampoo", "5 l"),
  ] },
  { brand: "Flex", products: p("tools", "pcs", "XFE 7-15 150|PE 14-2 150|XCE 8 125|Sander Pad 150 mm") },
  { brand: "Auto Finesse", products: [
    ...p("wash", "bottle", "Avalanche|Lather|Iron Out|Imperial Wheel Cleaner", "1 l"),
    ...p("interior", "bottle", "Spritz|Total Interior Cleaner|Hide Leather Cleanser", "500 ml"),
  ] },
];

export const brandsFor = (cat: Cat | null) =>
  CATALOG.filter((b) => !cat || b.products.some((x) => x.cat === cat)).map((b) => b.brand);

/** Products of a brand (typed loosely: "gyeon", "Гион", "koch") in a category. */
export function productsFor(brand: string, cat: Cat | null): { brand: string; product: Product }[] {
  const q = norm(brand);
  if (q.length < 2) return [];
  const hits = CATALOG.filter((b) => norm(b.brand).includes(q) || q.includes(norm(b.brand)) || ALIASES[q]?.includes(b.brand));
  return hits.flatMap((b) => b.products.filter((x) => !cat || x.cat === cat).map((product) => ({ brand: b.brand, product })));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-zа-яё0-9]/gi, "");
// how people type brands in Cyrillic or short
const ALIASES: Record<string, string[]> = {
  гион: ["Gyeon"], геон: ["Gyeon"], гйон: ["Gyeon"], кох: ["Koch-Chemie"], кохимия: ["Koch-Chemie"], кохихеми: ["Koch-Chemie"], koch: ["Koch-Chemie"],
  карпро: ["CarPro"], рупес: ["Rupes"], мензерна: ["Menzerna"], сонакс: ["Sonax"], меглиарс: ["Meguiar's"], мегуайрс: ["Meguiar's"], meguiars: ["Meguiar's"],
  гтекник: ["Gtechniq"], керамикпро: ["Ceramic Pro"], софт99: ["Soft99"], лабокосметика: ["Labocosmetica"], икспел: ["XPEL"], хпел: ["XPEL"], xpel: ["XPEL"],
  "3м": ["3M"], сантек: ["SunTek"], люмар: ["Llumar"], керхер: ["Kärcher"], karcher: ["Kärcher"], флекс: ["Flex"], ragcompany: ["The Rag Company"], chemicalguys: ["Chemical Guys"], autofinesse: ["Auto Finesse"], лейккантри: ["Lake Country"], lakecountry: ["Lake Country"],
};
