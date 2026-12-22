Pod::Spec.new do |s|
  s.name = 'GameAudio'
  s.version = '1.0.0'
  s.summary = 'CricMobile sound player'
  s.license = 'ISC'
  s.homepage = 'https://github.com/Declan-Coyne/cricmobile'
  s.author = 'CricMobile'
  s.source = { :git => 'https://github.com/Declan-Coyne/cricmobile.git', :tag => s.version.to_s }
  s.source_files = 'ios/Sources/**/*.swift'
  s.ios.deployment_target = '14.0'
  s.dependency 'Capacitor'
  s.swift_version = '5.1'
end
