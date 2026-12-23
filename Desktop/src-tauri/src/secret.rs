//! Cifra com a chave do próprio Windows (DPAPI): só este usuário, neste computador, consegue abrir.

#[cfg(windows)]
pub fn protect(plain: &[u8]) -> Option<Vec<u8>> {
    dpapi::run(plain, true)
}

#[cfg(windows)]
pub fn unprotect(sealed: &[u8]) -> Option<Vec<u8>> {
    dpapi::run(sealed, false)
}

#[cfg(windows)]
mod dpapi {
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::{
        Foundation::LocalFree,
        Security::Cryptography::{
            CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
        },
    };

    pub fn run(data: &[u8], seal: bool) -> Option<Vec<u8>> {
        let input =
            CRYPT_INTEGER_BLOB { cbData: u32::try_from(data.len()).ok()?, pbData: data.as_ptr().cast_mut() };
        let mut output = CRYPT_INTEGER_BLOB { cbData: 0, pbData: null_mut() };
        // SAFETY: o Windows só lê os `cbData` bytes da entrada, que vive até o fim da chamada. A saída é dele: é
        // copiada e devolvida com `LocalFree`.
        unsafe {
            let flags = CRYPTPROTECT_UI_FORBIDDEN;
            let done = if seal {
                CryptProtectData(&input, null(), null(), null(), null(), flags, &mut output)
            } else {
                CryptUnprotectData(&input, null_mut(), null(), null(), null(), flags, &mut output)
            };
            if done == 0 || output.pbData.is_null() {
                return None;
            }
            let copy = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
            LocalFree(output.pbData.cast());
            Some(copy)
        }
    }
}

/// Fora do Windows não há onde guardar com segurança: a credencial vale só até fechar.
#[cfg(not(windows))]
pub fn protect(_plain: &[u8]) -> Option<Vec<u8>> {
    None
}

#[cfg(not(windows))]
pub fn unprotect(_sealed: &[u8]) -> Option<Vec<u8>> {
    None
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn so_o_windows_abre_de_volta() {
        let sealed = protect(b"sbg_segredo").unwrap();
        assert!(!sealed.windows(7).any(|part| part == b"segredo"));
        assert_eq!(unprotect(&sealed).unwrap(), b"sbg_segredo");
        assert!(unprotect(b"qualquer coisa").is_none());
    }
}
