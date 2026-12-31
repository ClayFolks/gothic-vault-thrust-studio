// Made by Farbod Yekta.
//! CLI: gothic-vault-thrust [--arch gothic|roman|catenary] [--span m] [--thickness m] [--rise ratio] [--voussoirs n]
use gothic_vault_thrust::{analyze, to_json, ArchParams, ArchType};

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let get = |name: &str| -> Option<String> {
        args.iter().position(|a| a == name).and_then(|i| args.get(i + 1).cloned())
    };
    let kind = match get("--arch").as_deref() {
        Some("roman") => ArchType::Roman,
        Some("catenary") => ArchType::Catenary,
        _ => ArchType::Gothic,
    };
    let p = ArchParams {
        kind,
        span: get("--span").and_then(|v| v.parse().ok()).unwrap_or(8.0),
        rise_ratio: get("--rise").and_then(|v| v.parse().ok()).unwrap_or(0.87),
        thickness: get("--thickness").and_then(|v| v.parse().ok()).unwrap_or(0.55),
        voussoirs: get("--voussoirs").and_then(|v| v.parse().ok()).unwrap_or(21),
        depth: 1.0,
        density: 2400.0,
    };
    let r = analyze(&p);
    println!("{}", to_json(&p, &r));
}
