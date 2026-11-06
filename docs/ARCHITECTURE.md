# Local animation engine direction

The existing UI and project data remain in place. Replace legacy agent-driven scene planning incrementally with a local director. Coding agents help develop the product but are not runtime requirements for animation production.

The target pipeline is script and voice timing → director → versioned scene plan → character, motion and environment systems → renderer → local preview and export. Each system must report unsupported actions rather than pretending to execute them. Preserve old project compatibility during migration.

Build reusable character identities and rigs, composable motion and contact, procedural environments, and rule-based scene planning in that order. The director's initial vocabulary will be limited; arbitrary script understanding is not promised. Test a complete original scene before expanding scope. Retain Three.js unless measured results justify a change.

Old style prompts and downloaded asset packs have been removed at the owner's request. Legacy pipelines that require them will fail until replaced. Do not add generative image/video services, training, or AI-provider dependencies to the local production path. Analyze future references as technical measurements without copying protected assets.

Optimize for an i5-8350U and 8 GB RAM: stream video, limit texture and shadow sizes, reuse assets, and measure memory and render time. The owner operates the application through the UI.
