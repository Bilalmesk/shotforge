import type { DeviceSpec, DeviceKey, StoreTarget } from './types.js';
/**
 * Store targets, checked against the live documentation on 2026-12-12.
 *
 * Apple: up to 10 images per device size, PNG or JPEG, no alpha channel. Only
 * one iPhone size and the iPad size are mandatory, but the sizes below are the
 * ones App Store Connect still accepts and displays per device class.
 *
 * Google Play: 2-8 phone screenshots, PNG or JPEG, <= 8 MB each, each side
 * between 320 and 3840 px, and the long side no more than 2.3x the short side.
 * 1080x1920 is the resolution Play itself asks for when it promotes an app, so
 * that is the phone target.
 */
export declare const STORE_TARGETS: StoreTarget[];
export declare const TARGETS_BY_ID: Record<string, StoreTarget>;
export declare const DEVICES: Record<DeviceKey, DeviceSpec>;
export interface SpecIssue {
    targetId: string;
    problem: string;
}
/** Cheap guard rails so a new target cannot silently break a store rule. */
export declare function validateTargets(targets?: StoreTarget[]): SpecIssue[];
