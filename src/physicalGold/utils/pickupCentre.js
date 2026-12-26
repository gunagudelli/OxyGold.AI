// Single OXYGOLD self-pickup centre shown at checkout and on pickup orders.
// Same text as the website (CartSlider PICKUP_CENTRE); the server keeps the
// authoritative copy (oxygold.pickup.*), so keep this in step with it.
export const PICKUP_CENTRE = {
  name: "OXYGOLD.AI — Miyapur Metro",
  address:
    "AI Research Center, Entrance D, SE02 Concourse, Miyapur Metro Station, Hyderabad, Telangana 500049",
  timing: "Collect same day or next day. Please carry a valid photo ID.",
};

export const isSelfPickup = (order) =>
  String(order?.collectionType || "").trim().toUpperCase() === "SELF_PICKUP";
