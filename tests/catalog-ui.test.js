const assert = require("node:assert/strict");
const Module = require("node:module");
const { test } = require("node:test");
const React = require("react");

require("sucrase/dist/register").addHook(".js", { transforms: ["imports", "jsx"] });

const native = {
  View: "View", Text: "Text", Pressable: "Pressable", TouchableOpacity: "TouchableOpacity",
  ActivityIndicator: "ActivityIndicator", StyleSheet: { create: (styles) => styles },
  useWindowDimensions: () => ({ width: 360, height: 780, fontScale: 1 }),
};
const reactMock = {
  ...React,
  useState: (initial) => [initial, () => {}],
  useEffect: () => {},
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "react") return reactMock;
  if (request === "react-native") return native;
  if (request === "react-native-safe-area-context") return { useSafeAreaInsets: () => ({ bottom: 0 }) };
  if (request === "@expo/vector-icons") return { Ionicons: "Icon" };
  if (request === "expo-image") return { Image: "ExpoImage" };
  if (request === "../api/sharedCatalogReads") return {};
  return originalLoad.call(this, request, parent, isMain);
};

const Card = require("../src/physicalGold/components/ProductCard").default.type;
const Frame = require("../src/physicalGold/components/ProductCardFrame").default;
const AddControl = require("../src/physicalGold/components/CardAddControl").default.type;
const Action = require("../src/physicalGold/components/PgActionButton").default.type;
const Qty = require("../src/physicalGold/components/PgQtyStepper").default.type;
const Image = require("../src/physicalGold/components/ProductImage").default.type;
const Checkout = require("../src/physicalGold/components/CheckoutPaymentPanel").default;
const BillDetailsCard = require("../src/physicalGold/components/BillDetailsCard").default;
Module._load = originalLoad;

const {
  getProductCardCopy, formatCardPrice, getCardOffer, getHomeSearchProducts, isCardOutOfStock,
} = require("../src/physicalGold/utils/productCardContent");

const product = {
  id: 7,
  productName: "ASKOXY.AI Gold Coin – 5 Grams | 22KT 916",
  variants: [{ id: 29, price: 57450, mrp: 60000, weight: 5, stockQuantity: 3 }],
};

function find(tree, predicate) {
  if (!React.isValidElement(tree)) return null;
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray(tree.props.children)) {
    const match = find(child, predicate);
    if (match) return match;
  }
  return null;
}

function button(tree, label) {
  return find(tree, (node) => node.props.accessibilityRole === "button" && node.props.accessibilityLabel === label);
}

test("Home search adds matching catalogue items and prefers priced API results", () => {
  const cached = [
    { id: 1, productName: "OXYGOLD.AIJewellers Ganesh Silver Coin", price: 3000 },
    { id: 2, name: "Ganesh Silver Coin", price: 875 },
    { id: 3, name: "Gold Coin", price: 7000 },
    { id: 4, name: "Ganesh Silver Coin", price: 0 },
  ];
  const apiMatch = { id: "1", productName: cached[0].productName, variants: [{ price: 3500 }] };
  assert.deepEqual(getHomeSearchProducts([apiMatch], cached, "silver ganesh"), [apiMatch, cached[1]]);
  assert.deepEqual(getHomeSearchProducts([], cached, "Ganesh"), cached.slice(0, 2));
  assert.deepEqual(getHomeSearchProducts([], cached, "unknown"), []);
});

test("Cart and Checkout bill details display the API handling charge separately", () => {
  const handlingRow = (handling) =>
    find(BillDetailsCard({ subtotal: 7000, making: 40, handling, total: 7050 }), (node) =>
      node.props.label === "Handling charges");

  assert.equal(handlingRow(10).props.value, "₹10");
  assert.equal(handlingRow(0).props.value, "₹0");
  assert.equal(handlingRow(null), null);
});

function press(control) {
  assert.ok(control, "control is rendered");
  assert.ok(!control.props.disabled, "control is enabled");
  control.props.onPress();
}

test("card title and metadata display weight and purity once", () => {
  assert.deepEqual(getProductCardCopy(product.productName, 5), {
    title: "ASKOXY.AI Gold Coin – 5 Grams | 22KT 916", metadata: "5 g · 22KT 916",
  });
  assert.deepEqual(getProductCardCopy("OXYGOLD.AIJewellers Ganesh Silver Coin (20g)", "20g", "999"), {
    title: "OXYGOLD.AI Jewellers Ganesh Silver Coin (20g)", metadata: "20g · 999",
  });
});

test("price ranges and discounts use actual prices and valid MRP", () => {
  assert.equal(formatCardPrice("₹1,200 – ₹1,800"), "₹1,200–₹1,800");
  assert.equal(formatCardPrice("0"), null);
  assert.equal(getCardOffer(57450, null), null);
  assert.equal(getCardOffer(57450, 54000), null);
  assert.deepEqual(getCardOffer(57450, 60000), { percent: 4, original: "₹60,000" });
});

test("details, wishlist and Add to Cart use the original product and variant", () => {
  const calls = [];
  const name = product.productName;
  const frame = Card({
    product, onPress: (item) => calls.push(["details", item.id]),
    onWishlistToggle: (item) => calls.push(["wishlist", item.id]),
    onAddToCart: (item, variant) => calls.push(["cart", item.id, variant.id]),
  });
  const rendered = Frame(frame.props);
  press(button(rendered, `View ${name}`));
  press(button(rendered, `Save ${name} to wishlist`));
  // Cart-capable cards render the ADD TO CART control (CardAddControl).
  const add = button(AddControl(frame.props.mediaAction.props), `Add ${name} to cart`);
  assert.ok(add.props.hitSlop, "small control keeps an enlarged touch target");
  press(add);
  assert.deepEqual(calls, [["details", 7], ["wishlist", 7], ["cart", 7, 29]]);
});

test("Buy Now preserves the selected variant and disables duplicate presses while loading", () => {
  const calls = [];
  const onBuyNow = (item, variant) => calls.push([item.id, variant.id]);
  const action = Card({ product, onBuyNow }).props.children.props;
  press(Action(action));
  const loading = Action(Card({ product, onBuyNow, buyingNow: true }).props.children.props);
  assert.equal(loading.props.disabled, true);
  assert.equal(loading.props.accessibilityState.busy, true);
  assert.deepEqual(calls, [[7, 29]]);
});

test("quantity controls send the correct deltas and respect busy / sold-out states", () => {
  const calls = [];
  const name = product.productName;
  const inputs = {
    product, onAddToCart: () => {}, onChangeQty: (...args) => calls.push(args),
    cartVariantIds: new Set(["29"]), cartQtyMap: { 29: { qty: 2 } },
  };
  const stepper = AddControl(Card(inputs).props.mediaAction.props);
  press(button(stepper, `Increase quantity of ${name}`));
  press(button(stepper, `Decrease quantity of ${name}`));
  assert.deepEqual(calls, [[7, 29, 1], [7, 29, -1]]);

  // At quantity 1 the left button removes the item.
  const single = AddControl(Card({ ...inputs, cartQtyMap: { 29: { qty: 1 } } }).props.mediaAction.props);
  assert.ok(button(single, `Remove ${name} from cart`));

  // While a quantity update is in flight both buttons are disabled.
  const busy = AddControl(Card({ ...inputs, qtyBusyVariant: "29" }).props.mediaAction.props);
  assert.equal(button(busy, `Increase quantity of ${name}`).props.disabled, true);
  assert.equal(button(busy, `Decrease quantity of ${name}`).props.disabled, true);

  // Sold out (not in cart): no Add button, a SOLD OUT label instead.
  const soldOut = { ...product, variants: [{ ...product.variants[0], stockQuantity: 0 }] };
  assert.equal(isCardOutOfStock("OUT_OF_STOCK"), true);
  assert.equal(isCardOutOfStock("ACTIVE"), false);
  const soldOutControl = AddControl(Card({ product: soldOut, onAddToCart: () => {} }).props.mediaAction.props);
  assert.equal(button(soldOutControl, `Add ${name} to cart`), null);
  assert.equal(soldOutControl.props.accessibilityLabel, `${name}: sold out`);
});

// Known gap (not changed here — business logic): when an item already in the
// cart goes out of stock, the card shows SOLD OUT and hides the − qty +
// control, so it can only be removed from the Cart screen.
test.todo("card keeps a remove-from-cart control when an in-cart item goes out of stock");

test("recommended products open details through the same card and image policy", () => {
  let chosen;
  const frame = Card({ product, onPress: (item) => { chosen = item.id; } });
  press(button(Frame(frame.props), `View ${product.productName}`));
  assert.equal(chosen, 7);
  const uri = "https://example.invalid/product.png";
  const image = Image({ uri });
  assert.equal(image.props.contentFit, "contain");
  assert.equal(image.props.cachePolicy, "memory-disk");
  assert.equal(image.props.recyclingKey, uri);
  assert.equal(image.props.transition, 0);
});

test("Cart / Checkout quantity stepper sends deltas and guards increments", () => {
  const calls = [];
  const props = { qty: 2, onIncrement: () => calls.push(1), onDecrement: () => calls.push(-1) };
  const stepper = Qty(props);
  press(button(stepper, "Increase quantity"));
  press(button(stepper, "Decrease quantity"));
  assert.deepEqual(calls, [1, -1]);
  assert.ok(button(Qty({ ...props, qty: 1 }), "Remove from cart"), "qty 1 shows remove");
  assert.equal(button(Qty({ ...props, disableIncrement: true }), "Increase quantity").props.disabled, true);
  const loading = Qty({ ...props, loading: true });
  assert.equal(button(loading, "Increase quantity").props.disabled, true);
  assert.equal(button(loading, "Decrease quantity").props.disabled, true);
});

test("checkout forwards payment selection and places orders only through the supplied handler", () => {
  const calls = [];
  const props = {
    codAvailable: true, paymentMode: "CASHFREE", setPaymentMode: (mode) => calls.push(mode),
    payableAmount: 5000, checkoutLoading: false, disabled: false, onPay: () => calls.push("place order"),
  };
  const checkout = Checkout(props);
  const online = find(checkout, (node) => node.props.accessibilityRole === "radio" && String(node.key).endsWith("$CASHFREE"));
  const cod = find(checkout, (node) => node.props.accessibilityRole === "radio" && String(node.key).endsWith("$COD"));
  assert.equal(online.props.accessibilityState.checked, true);
  press(cod);
  press(button(checkout, "Place order"));
  assert.deepEqual(calls, ["COD", "place order"]);
  const busy = button(Checkout({ ...props, disabled: true, checkoutLoading: true }), "Place order");
  assert.equal(busy.props.disabled, true);
  assert.equal(busy.props.accessibilityState.busy, true);
});
