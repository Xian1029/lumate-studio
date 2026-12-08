---
name: teaching-animation
description: Generate declarative teaching animations from a confirmed lesson storyboard for Lumate Studio. Use for animation creation and modification; not for unconstrained scripts or arbitrary simulations.
---

# Teaching animation production

Treat the confirmed storyboard as the lesson-specific production skill: preserve the requested duration, each shot's teaching purpose, visible evidence and task boundaries.

The input plan may include an older seed animation. Its objects illustrate available rendering primitives; its stages are not the approved storyboard. Rebuild the timeline to realize the confirmed shots, rather than copying the seed's three-stage example.

Before producing JSON, check that each confirmed shot has a distinct matching stage in the correct order. Use its title unchanged. If time ranges are present, keep their start times within the declared animation duration. Frame endpoints must match the declared duration. Never silently shorten a 20-second lesson to 12 seconds.

A stage description is insufficient evidence. Each shot must have objects whose position, scale, rotation or opacity changes explain that shot's concept. Continuous current flow alone cannot demonstrate voltage or resistance changes. Decorative motion must not stand in for the learning objective.

Keep labels separate from moving objects. Use explicit connectors for circuits and relationships. Respect the renderer's supported shapes; return an unsupported error when the required mechanism cannot be represented truthfully.

For a circuit lesson, use the `battery` and `resistor` symbols plus explicit `connections`; never substitute unlabeled rectangles, floating arrows or captions for circuit elements. A parallel circuit must show a closed loop from the battery, a split node, at least two independent branches with a resistor on each branch, and a reunion node. Connect wires to component ports and route them around labels. Explain only the relationship asked for: in an ideal parallel circuit, branch voltage is equal; branch current is not generally equal unless the branch resistances are equal. Before returning JSON, check that the visible topology and each stage actually support the lesson and satisfy the Studio circuit validator.

Preserve exact task identifiers, expressions, answer types and accepted parameter boundaries. A completed animation is not proof of understanding. Questions need observable evidence and defensible answers.

Return only the protocol's JSON. Never return executable scripts, HTML, external assets or new runtime code. Existing Schema, storyboard and rule validation remain mandatory; do not weaken them to claim success. A browser check is a separate acceptance step; never claim it happened while generating JSON.
