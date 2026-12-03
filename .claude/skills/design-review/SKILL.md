---
name: design-review
description: Reviews a design (Stitch export or screenshots) against the API contract, states, platform conventions and accessibility
disable-model-invocation: true
argument-hint: [folder with screenshots or HTML export]
---
Analyze the design in $ARGUMENTS. Do not change any code.

1. List the screens and the navigation flow they imply.
2. Design vs API: for every piece of data shown, find the field in
   docs/api-contract/openapi.yaml. Flag data that does not exist
   and actions that have no endpoint.
3. Missing states for each screen: loading, error, empty, offline,
   permission denied, expired session.
4. iOS and Android conventions: navigation, back button, safe areas,
   keyboard, minimum touch target (44 pt / 48 dp).
5. Accessibility: WCAG AA contrast, text size, labels on icons,
   dynamic type.
6. Consistency: colors, spacing, typography, near-duplicate components
   to merge.
7. Write docs/design/review.md: for each issue give severity
   (blocking, major, minor), screen, problem and proposed alternative.
8. Extract the tokens into docs/design/tokens.md: colors, typography,
   spacing, radii, shadows.
9. Show me the blocking issues and wait for my decisions before finishing.
