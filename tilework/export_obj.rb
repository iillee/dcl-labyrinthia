
out = File.open("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/export_log.txt", 'w')
begin
  m = Sketchup.active_model
  m.entities.grep(Sketchup::Group).each{|g| g.name = g.definition.name.sub('#','_') }
  opts = { :triangulated_faces => true, :doublesided_faces => false, :edges => false, :author_attribution => false, :texture_maps => true, :selectionset_only => false, :preserve_instancing => false, :units => 'meter', :swap_yz => false }
  ok = m.export("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/tiles_02_all.obj", opts)
  out.puts "export obj #{ok}"
rescue => ex
  out.puts "ERR #{ex} #{ex.backtrace.first(3)}"
ensure
  out.close
end
Sketchup.quit
