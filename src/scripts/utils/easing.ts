import CustomEase from "gsap/CustomEase";
import gsap from "gsap";

gsap.registerPlugin(CustomEase);

export const mattEasing = CustomEase.create("mattEasing", "0.4, 0, 0, 1");

// The --ease-expo-out token's curve, not gsap's exponential "expo.out".
export const expoOut = CustomEase.create("expoOut", "0.19, 1, 0.22, 1");
