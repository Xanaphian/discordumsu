; v1.72.5: kurulum/güncelleme bitince Windows'a "simgeler değişti" de; yoksa görev çubuğuna
; sabitlenmiş Naphian kısayolu (exe yolu aynı: Kovan.exe) eski simgeyi önbellekten göstermeyi sürdürüyor.
!macro customInstall
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
