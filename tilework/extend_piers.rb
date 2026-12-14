
out = File.open("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/extend_piers_log.txt", 'w')
begin
  m = Sketchup.active_model
  r = lambda{|v| v.to_m.round(3)}
  ext = 60.m
  Dir.mkdir("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/obj_long") unless Dir.exist?("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/obj_long")
  m.entities.grep(Sketchup::Group).each do |g|
    name = g.definition.name.sub('#','_')
    t = g.transformation
    bottoms = g.entities.grep(Sketchup::Face).select{|f| n = f.normal.transform(t); n.z < -0.999 && (f.outer_loop.vertices.first.position.transform(t).z.to_m + 99.75).abs < 0.01 }
    out.puts "== #{name}: #{bottoms.size} pier bottom face(s), area #{bottoms.map{|f| (f.area * 0.0254 * 0.0254).round(2)}}"
    bottoms.each{|f| f.pushpull(ext) }
    out.puts "  bounds after min=#{g.bounds.min.to_a.map(&r)} max=#{g.bounds.max.to_a.map(&r)}"
    sel = m.selection; sel.clear; sel.add(g)
    ok = m.export("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/obj_long/#{name}.obj", { :triangulated_faces => true, :doublesided_faces => false, :edges => false, :author_attribution => false, :texture_maps => true, :selectionset_only => true, :preserve_instancing => false, :units => 'meter', :swap_yz => true })
    out.puts "  export => #{ok}"
  end
  m.save("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/tiles_02_longpiers.skp")
  out.puts "saved copy"
rescue => ex
  out.puts "ERR #{ex} #{ex.backtrace.first(3)}"
ensure
  out.close
end
Sketchup.quit
