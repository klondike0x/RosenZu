use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};
use std::{env, fs, path::Path};

fn decode(text: &str) -> String {
    String::from_utf8(STANDARD.decode(text.trim()).expect("Invalid base64")).expect("Invalid UTF-8")
}

fn main() {
    let version = env::args().nth(1).expect("Expected version");
    let bundle = env::args().nth(2).expect("Expected bundle directory");
    let key =
        PublicKey::decode(&decode(include_str!("../updater.pub"))).expect("Invalid public key");
    for (kind, name) in [
        ("msi", format!("RosenZu_{version}_x64_en-US.msi")),
        ("nsis", format!("RosenZu_{version}_x64-setup.exe")),
    ] {
        let dir = Path::new(&bundle).join(kind);
        let text = fs::read_to_string(dir.join(format!("{name}.sig"))).expect("Missing signature");
        let sig = Signature::decode(&decode(&text)).expect("Invalid signature format");
        let bytes = fs::read(dir.join(&name)).expect("Missing installer");
        key.verify(&bytes, &sig, false)
            .expect("Signature check failed");
        let fields: Vec<_> = sig.trusted_comment().split('\t').collect();
        for (prefix, value) in [("version:", &version), ("file:", &name)] {
            let values: Vec<_> = fields
                .iter()
                .filter_map(|s| s.strip_prefix(prefix))
                .collect();
            assert_eq!(values, [value.as_str()], "Invalid signed {prefix}");
        }
        println!("Verified {name}");
    }
}
