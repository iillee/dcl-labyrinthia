
out = File.open("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/export_each_log.txt", 'w')
begin
  m = Sketchup.active_model
  r = lambda{|v| v.to_m.round(3)}
  groups = m.entities.grep(Sketchup::Group)
  Dir.mkdir("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/obj") unless Dir.exist?("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/obj")
  groups.each do |g|
    name = g.definition.name.sub('#','_')
    t = g.transformation
    out.puts "== #{name} bounds min=#{g.bounds.min.to_a.map(&r)} max=#{g.bounds.max.to_a.map(&r)}"
    levels = Hash.new{|h,k| h[k]=[]}
    sloped = 0
    g.entities.grep(Sketchup::Face).each do |f|
      n = f.normal.transform(t)
      pts = f.outer_loop.vertices.map{|v| v.position.transform(t)}
      xs = pts.map{|p| r.(p.x)}; ys = pts.map{|p| r.(p.y)}; zs = pts.map{|p| r.(p.z)}
      if n.z.abs > 0.999
        levels[[zs.first, n.z > 0 ? 'up' : 'down']] << "x[#{xs.min},#{xs.max}] y[#{ys.min},#{ys.max}]"
      elsif n.z.abs > 0.01
        sloped += 1
        out.puts "  sloped n=#{[n.x,n.y,n.z].map{|v| v.round(3)}} x[#{xs.min},#{xs.max}] y[#{ys.min},#{ys.max}] z[#{zs.min},#{zs.max}]"
      end
    end
    levels.keys.sort_by{|k| -k[0]}.each{|k| out.puts "  z=#{k[0]} #{k[1]}: #{levels[k].join('; ')}"}
    # vertical faces: distinct z ranges (arches/legs)
    vz = g.entities.grep(Sketchup::Face).select{|f| f.normal.transform(t).z.abs < 0.01}.map{|f| pts=f.outer_loop.vertices.map{|v| v.position.transform(t)}; [r.(pts.map(&:z).min), r.(pts.map(&:z).max)]}.uniq
    out.puts "  vertical z-ranges: #{vz.sort.inspect}"
    sel = m.selection; sel.clear; sel.add(g)
    ok = m.export("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/obj/#{name}.obj", { :triangulated_faces => true, :doublesided_faces => false, :edges => false, :author_attribution => false, :texture_maps => true, :selectionset_only => true, :preserve_instancing => false, :units => 'meter', :swap_yz => true })
    out.puts "  export #{name}.obj => #{ok}"
  end
rescue => ex
  out.puts "ERR #{ex} #{ex.backtrace.first(3)}"
ensure
  out.close
end
Sketchup.quit
