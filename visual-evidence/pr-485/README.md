# PR 485: hidden-table controls

Runtime revision: 1eb67cc85b2a8d8ac725f449dff6d3cd01fbe58d

Headless Microsoft Edge on RedSprite rendered the actual creation and management React components with an isolated synthetic data harness and repository design CSS. The initial setting is false. An owner can toggle the setting, see its effect described, save, and reload it. The control is absent for a synthetic non-owner administrator. The checks cover navigation via keyboard, a touch/mobile viewport, desktop (1440px), tablet (820px), phone (390px), and a narrow phone (320px). No horizontal overflow was observed.

This is component visual evidence, not a hosted authentication, Firestore deployment, or multi-account end-to-end test. Data and labels are synthetic; the screenshots contain no production data or credentials.
