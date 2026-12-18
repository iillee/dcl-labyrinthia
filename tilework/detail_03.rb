out = File.open("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/detail_03.txt", 'w')
begin
  m = Sketchup.active_model
  r = lambda{|v| v.to_m.round(3)}
  outd = "C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/obj_03"
  Dir.mkdir(outd) unless Dir.exist?(outd)
  i = 0
  m.entities.grep(Sketchup::Group).each do |g|
    i += 1
    t = g.transformation
    out.puts "== ##{i} def=#{g.definition.name} name='#{g.name}' min=#{g.bounds.min.to_a.map(&r)} max=#{g.bounds.max.to_a.map(&r)} xaxis=#{t.xaxis.to_a.map{|v| v.round(3)}} yaxis=#{t.yaxis.to_a.map{|v| v.round(3)}}"
    levels = Hash.new{|h,k| h[k]=[]}
    g.entities.grep(Sketchup::Face).each do |f|
      n = f.normal.transform(t)
      pts = f.outer_loop.vertices.map{|v| v.position.transform(t)}
      xs = pts.map{|p| r.(p.x)}; ys = pts.map{|p| r.(p.y)}; zs = pts.map{|p| r.(p.z)}
      if n.z.abs > 0.999
        levels[[zs.first, n.z > 0 ? 'up' : 'down']] << "x[#{xs.min},#{xs.max}] y[#{ys.min},#{ys.max}] a=#{f.area.to_m.to_m.round(1)} mat=#{f.material ? f.material.name : '-'}"
      end
    end
    levels.keys.sort_by{|k| -k[0]}.first(14).each{|k| out.puts "  z=#{k[0]} #{k[1]}: #{levels[k].first(6).join('; ')}#{levels[k].size > 6 ? ' (+' + (levels[k].size-6).to_s + ')' : ''}"}
    sel = m.selection; sel.clear; sel.add(g)
    nm = "g#{i}_#{g.definition.name.sub('#','_')}"
    ok = m.export("#{outd}/#{nm}.obj", { :triangulated_faces => true, :doublesided_faces => false, :edges => false, :texture_maps => true, :selectionset_only => true, :units => 'meter', :swap_yz => true })
    out.puts "  export #{nm} => #{ok}"
  end
  m.selection.clear
  v = m.active_view
  v.zoom_extents
  v.write_image("#{outd}/view_all.png", 1600, 1200, true, 0.9)
rescue => ex
  out.puts "ERR #{ex} #{ex.backtrace.first(3)}"
ensure
  out.close
end
Sketchup.quit
